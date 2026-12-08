import { createHash } from "node:crypto";
import { posix } from "node:path";
import { LEXICON, detectTerms, unexplainedCursorMentions } from "./lexicon.mjs";
import { modelsFile } from "./models.mjs";
import { rewriteUserCommands, skillRefs } from "./refs.mjs";
import { emitFrontmatter, field, parseFrontmatter } from "./util.mjs";
import { PATCHES } from "../patches.mjs";

const LINK = /\]\(([^)\s]+)\)/g;
const text = (value) => ({ bytes: Buffer.from(value), executable: false });
const resolveNote = (note, ctx) => (typeof note === "function" ? note(ctx) : note);

/** What every file of one harness renders with. `root` is where the tree lives on this machine. */
export function makeContext({ harness, orchestrator, config, root, peers, source }) {
  return { harness, orchestrator, config, root, peers, names: new Set(source.skills.keys()), upstream: source.upstream };
}

/**
 * The context one file renders with: how that file names another path in the tree.
 *
 * A harness with no `anchor` gets absolute paths under `root`, so its tree is valid only where it
 * was built. That is for a harness that can hand the model a skill's text with no location attached.
 * A portable harness answers `anchor(file)` with a prefix the harness itself resolves when it loads
 * the file, or with `null`, and then a path is written relative to the file. Neither depends on
 * where the tree is installed, so such a tree can be committed and served by a marketplace.
 */
export function scoped(ctx, file) {
  const anchor = ctx.harness.anchor ? ctx.harness.anchor(file) : ctx.root;
  const relative = anchor === null;
  const to = (target) => (relative ? posix.relative(posix.dirname(file), target) || "." : [anchor, target].filter(Boolean).join("/"));
  return {
    ...ctx,
    file,
    relative,
    root: to(""),
    skillDir: (name) => to(`skills/${name}`),
    skillPath: (name) => to(`skills/${name}/SKILL.md`),
    agentPath: (name) => to(`agents/${name}.md`),
    modelsPath: to("pstack-models.md"),
    /** A path as a sentence of this file states it. */
    here: (path) => (relative ? `\`${path}\` (relative to this file's folder)` : `\`${path}\``),
    /** A path as it goes into a subagent's brief, where "relative to this file" means nothing. */
    inBrief: (path) => (relative ? `<absolute path of ${path}>` : path),
  };
}

/** A relative path a note names: `../x`, `./x`, `..`, or `.` at the start of a code span or after a space in one. */
const RELATIVE_PATH = /[`\s]\.\.?(\/|`)/;

/**
 * A short name for exactly this content. It is the build part of the plugin's version: Claude Code
 * serves an installed plugin from its cache until the version string changes, so a version that
 * stayed the same across a commit would leave every install on the old text.
 */
function contentId(files) {
  const hash = createHash("sha256");
  for (const path of [...files.keys()].sort()) hash.update(`${path}\0${files.get(path).executable ? "x" : "-"}\0`).update(files.get(path).bytes);
  return hash.digest("hex").slice(0, 8);
}

/** Applies each patch for this file. A patch whose anchor is not there exactly once is a problem. */
function applyPatches(path, body, ctx, problems) {
  let patched = body;
  for (const patch of PATCHES.filter((candidate) => candidate.file === path)) {
    const count = patched.split(patch.find).length - 1;
    if (count !== 1) {
      problems.push(`patch ${patch.id}: anchor found ${count} times in ${path}, expected 1. Upstream changed this text; update patches.mjs.`);
      continue;
    }
    const replacement = patch.replace[ctx.harness.id];
    if (replacement) patched = patched.replace(patch.find, () => replacement(ctx));
  }
  return patched;
}

/** A relative link that leaves the rendered tree points at the pinned upstream commit instead. */
function fixLinks(path, body, skill, known, ctx, problems) {
  return body.replace(LINK, (whole, href) => {
    const target = href.replace(/[#?].*$/, "");
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("/")) return whole;
    const resolved = posix.normalize(posix.join(posix.dirname(path), target)).replace(/\/$/, "");
    if (known.has(resolved)) return whole;
    if (resolved.startsWith("..") || !skill.upstreamPath) {
      problems.push(`${path}: link ${href} resolves outside the tree`);
      return whole;
    }
    const plugin = skill.upstreamPath.split("/")[0];
    const kind = /\.[a-z0-9]+$/i.test(resolved) ? "blob" : "tree";
    return `](${ctx.upstream.repository}/${kind}/${ctx.upstream.commit}/${plugin}/${resolved}${href.slice(target.length)})`;
  });
}

function listNames(refs) {
  const leaves = refs.filter((name) => name.startsWith("principle-"));
  const shown = leaves.length > 3 ? refs.filter((name) => !name.startsWith("principle-")) : refs;
  const names = shown.map((name) => `\`${name}\``).join(", ");
  if (leaves.length <= 3) return names;
  return names ? `${names}, and the \`principle-<title>\` leaves` : "the `principle-<title>` leaves";
}

/**
 * The notes block: what this one file needs to run in this harness, and nothing else. It sits in
 * the file the model is already reading, so there is no adapter document to go and find.
 */
function notesBlock({ path, body, skill, isSkillFile, ctx }) {
  const { harness, orchestrator } = ctx;
  const rows = [];
  const refs = skillRefs(body, ctx.names, skill?.name);
  // A skill with files of its own needs its folder stated: T3 Code delivers an invoked skill to Grok Build as bare text.
  if (isSkillFile && skill.files.size > 1 && !ctx.relative) {
    rows.push(`**This file** is \`${ctx.skillPath(skill.name)}\`. Relative paths below resolve from its folder, \`${ctx.skillDir(skill.name)}\`.`);
  }
  if (refs.length > 0) rows.push(harness.runSkill(listNames(refs), refs, ctx));

  const byNote = new Map();
  // An overlay skill is written for this system, so the Cursor names in it are deliberate.
  const terms = skill?.origin === "overlay" ? [] : detectTerms(body);
  for (const id of terms) {
    const parts = [resolveNote(harness.dialect[id], ctx), resolveNote(orchestrator.dialect[id], ctx)].filter(Boolean);
    if (parts.length === 0) continue;
    const note = parts.join(" ");
    byNote.set(note, [...(byNote.get(note) ?? []), LEXICON.find((term) => term.id === id).label]);
  }
  for (const [note, labels] of byNote) rows.push(`**${labels.join(", ")}** → ${note}`);
  if (rows.length === 0) return "";
  if (ctx.relative && rows.some((row) => RELATIVE_PATH.test(row))) {
    rows.unshift("**Paths in these notes** are relative to the folder this file is in, which you know from the path you loaded it by. Make a path absolute before you put it in a subagent's brief.");
  }

  return [
    `<!-- Generated by pstack-multi-harness for ${harness.title}. Edit harnesses/${harness.id}.mjs, not this block. -->`,
    `**Harness notes (${harness.title}).** pstack is written for Cursor, and this copy is compiled for ${harness.title}. Where the text below uses a Cursor name, do what these notes say. The notes win over the text.`,
    "",
    ...rows.map((row) => `- ${row}`),
  ].join("\n");
}

function inject(body, block) {
  if (!block) return body;
  const lines = body.split("\n");
  const first = lines.findIndex((line) => line.trim() !== "");
  if (first >= 0 && /^# /.test(lines[first])) {
    const rest = lines.slice(first + 1).join("\n").replace(/^\n+/, "");
    return `${lines.slice(0, first + 1).join("\n")}\n\n${block}\n\n${rest}`;
  }
  return `${block}\n\n${body.replace(/^\n+/, "")}`;
}

function renderMarkdown({ path, source, skill, known, ctx: tree, problems }) {
  const ctx = scoped(tree, path);
  const isSkillFile = path.endsWith("/SKILL.md");
  const { fields, body: rawBody } = isSkillFile ? parseFrontmatter(source) : { fields: [], body: source };
  if (isSkillFile && field(fields, "name") !== skill.name) {
    problems.push(`${path}: frontmatter name ${JSON.stringify(field(fields, "name") ?? "")} is not its folder name`);
  }
  let body = applyPatches(path, rawBody, ctx, problems);
  if (skill?.origin === "overlay") {
    const values = ctx.harness.placeholders(ctx);
    body = body.replace(/\{\{(\w+)\}\}/g, (whole, key) => {
      if (!(key in values)) problems.push(`${path}: harnesses/${ctx.harness.id}.mjs has no placeholder ${whole}`);
      return values[key] ?? whole;
    });
  }
  if (skill) body = fixLinks(path, body, skill, known, ctx, problems);
  body = rewriteUserCommands(body, ctx.names, ctx.harness.userCommand);
  if (skill?.origin !== "overlay") for (const line of unexplainedCursorMentions(body)) problems.push(`${path}: unmapped mention of Cursor: ${line.trim().slice(0, 140)}`);
  body = inject(body, notesBlock({ path, body, skill, isSkillFile, ctx }));
  const head = isSkillFile ? emitFrontmatter(ctx.harness.frontmatter(fields, skill, ctx)) : "";
  return `${head}${head && !body.startsWith("\n") ? "\n" : ""}${body}`;
}

/** Renders the whole tree for one harness. Pure: nothing is written and nothing outside is read. */
export function renderTree(ctx, source) {
  const problems = [];
  const files = new Map();
  for (const id of LEXICON.map((term) => term.id)) {
    if (!(id in ctx.harness.dialect)) problems.push(`harnesses/${ctx.harness.id}.mjs has no dialect entry for "${id}"`);
  }

  const known = new Set();
  for (const skill of source.skills.values()) {
    for (const rel of skill.files.keys()) {
      const parts = `skills/${skill.name}/${rel}`.split("/");
      for (let depth = 1; depth <= parts.length; depth++) known.add(parts.slice(0, depth).join("/"));
    }
  }

  for (const skill of source.skills.values()) {
    for (const [rel, file] of skill.files) {
      const path = `skills/${skill.name}/${rel}`;
      if (!rel.endsWith(".md")) {
        files.set(path, file);
        continue;
      }
      const rendered = renderMarkdown({ path, source: file.bytes.toString("utf8"), skill, known, ctx, problems });
      files.set(path, { bytes: Buffer.from(rendered), executable: file.executable });
    }
    for (const extra of ctx.harness.skillExtras?.(skill, ctx) ?? []) files.set(`skills/${skill.name}/${extra.path}`, text(extra.text));
  }

  for (const agent of source.agents.values()) {
    const { fields, body } = parseFrontmatter(agent.text);
    const local = scoped(ctx, `agents/${agent.name}.md`);
    const patched = applyPatches(local.file, body, local, problems);
    const commands = rewriteUserCommands(patched, ctx.names, ctx.harness.userCommand);
    const noted = inject(commands, notesBlock({ path: local.file, body: commands, isSkillFile: false, ctx: local }));
    for (const out of ctx.harness.agentFiles({ name: agent.name, fields, body: noted }, ctx)) files.set(out.path, text(out.text));
  }

  files.set("pstack-models.md", text(modelsFile(scoped(ctx, "pstack-models.md"))));
  const version = `${ctx.upstream.pstackVersion}+${contentId(files)}`;
  for (const out of ctx.harness.rootFiles({ ...ctx, version })) files.set(out.path, text(out.text));
  return { files, problems, version };
}
