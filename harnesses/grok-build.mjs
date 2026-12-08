import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { events, skillsInText } from "../e2e/run.mjs";
import { HOME, linkInto, ownedLinks, strayCopies, unlinkFrom } from "../src/install.mjs";
import { REPO, field } from "../src/util.mjs";
import { MUST_RUN, basePlaceholders, common } from "./shared.mjs";

const TITLE = "Grok Build";
const SKILLS = join(HOME, ".cursor/skills");
const AGENTS = join(HOME, ".cursor/agents");
const CURSOR_PLUGIN = join(HOME, ".cursor/plugins/cache/cursor-public/pstack");

const entries = (dir) => (existsSync(dir) ? readdirSync(dir).map((name) => ({ name, path: join(dir, name) })) : []);

/**
 * Grok Build, verified against the Cursor agent CLI 2026.12.04 and T3 Code's `cursor` driver.
 *
 * It is the Cursor agent with Grok and Composer models, so most of pstack's names are native and
 * map to `null` below. Two things are not native:
 *
 * - It hides slash-only skills from the model, and T3 Code delivers an invoked skill as bare text
 *   with no path. A skill that says "run `how`" then names something the model cannot find. So
 *   every sibling skill is given by absolute path.
 * - The model slugs pstack defaults to (Claude, Gemini) are not offered here.
 *
 * It has no `anchor`, so its tree is built for this machine and is not served by a marketplace:
 * T3 Code's skill picker reads `~/.cursor/skills` only, and bare text has no folder for a relative
 * path to start from.
 */
export default {
  id: "grok-build",
  title: TITLE,

  userCommand: (name) => `/${name}`,

  runSkill: (shown, refs, ctx) =>
    `**Other pstack skills** named below (${shown}) are files at \`${ctx.skillPath("<name>")}\`. Run one by reading that file in full with the \`Read\` tool, for example \`${ctx.skillPath(refs[0])}\`, and following it. Never answer from what you assume a skill says. ${MUST_RUN} These skills are hidden from your skill catalog on purpose, so a missing catalog entry does not mean a skill is absent. A subagent runs a skill the same way, so put the path in its brief.`,

  /** Cursor frontmatter is this harness's own dialect, so it stays as upstream wrote it. */
  frontmatter: (fields) => fields,

  dialect: {
    task: null,
    subagents: null,
    generalPurpose: null,
    potetoAgent: (ctx) =>
      `installed as a subagent type from \`~/.cursor/agents/\`. If \`Task\` rejects the type, spawn \`generalPurpose\` and make the first line of the prompt: \`Read ${ctx.agentPath("poteto-agent")} and follow it.\``,
    commentSicko: (ctx) =>
      `installed as a subagent type from \`~/.cursor/agents/\`. If \`Task\` rejects the type, spawn \`generalPurpose\` and make the first line of the prompt: \`Read ${ctx.agentPath("comment-sicko")} and follow it.\``,
    readonly: 'this `Task` tool has no `readonly` field. Say "do not edit files" in the brief and check `git status` afterward.',
    environment:
      "this account has no Cursor cloud agents. Omit `environment`. For a worker that needs its own checkout, create a git worktree with `git worktree add` and tell the worker to work only there. In place of `cloud_base_branch: <b>`, base that worktree on `<b>`.",
    background: null,
    resume: null,
    fileAttachments: null,
    askQuestion: null,
    todolist: null,
    modelSlugs: (ctx) =>
      `only Grok and Composer models run here. A Claude, Gemini, or GPT slug named below is rejected, so never pass one to \`Task\`. Read the role's line in \`${ctx.modelsPath}\` once per session and use it. Its values are \`Task\` \`model\` slugs, passed as written. For \`auto\`, \`inherit\`, or \`inherit-parent\`, omit \`model\`.`,
    modelsRule: (ctx) => `\`${ctx.modelsPath}\`. Read it; it is not preloaded. \`/setup-pstack\` explains how to change it.`,
    cursorSkillsPath: null,
    cursorPluginsPath: (ctx) => `pstack is not a Cursor plugin here. It is installed at \`${ctx.root}\`.`,
    cursorRules: null,
    transcripts: null,
    bugbot: common(TITLE).bugbot,
    automations: common(TITLE).automations,
    cloudAgent: "this account has no Cursor cloud agents. Use a `Task` worker in its own git worktree, which you create with `git worktree add` and name in the brief.",
    prTool: common(TITLE).prTool,
    cursorProject: "there are no Cursor Projects here. This thread is the coordinator and its workers are `Task` subagents.",
    loop: null,
    watchPr: null,
    imageGen: null,
    teamKit: (ctx) =>
      `\`deslop\`, \`control-ui\`, and \`control-cli\` are bundled with this install, not loaded from the \`cursor-team-kit\` plugin. Run them like any other pstack skill, by reading \`${ctx.skillPath("<name>")}\`.`,
    visualize: "use the `visualize` skill only if your catalog lists it. Otherwise draw with Mermaid.",
    createSkill: null,
  },

  modelNotes: () => [
    '- A value such as `grok-4.7-xhigh` is a `Task` `model` slug. Pass it as written: `model: "grok-4.7-xhigh"`.',
    "- `inherit` means: omit `model`, so the subagent runs on this thread's model.",
    "- Only Grok and Composer slugs are offered here. If `Task` rejects a slug, never pass it again: omit `model` and say so.",
  ],

  /** `inherit` keeps a subagent on the thread's Grok model. Upstream's slug is a Claude one. */
  agentFiles({ name, fields, body }) {
    const lines = [`name: ${name}`, `description: ${JSON.stringify(field(fields, "description") ?? name)}`];
    if (field(fields, "model")) lines.push("model: inherit");
    if (String(field(fields, "is_background")) === "true") lines.push("is_background: true");
    return [{ path: `agents/${name}.md`, text: `---\n${lines.join("\n")}\n---\n\n${body.replace(/^\n+/, "")}` }];
  },

  rootFiles: () => [],

  placeholders: (ctx) => ({ ...basePlaceholders(ctx), RESTART: "Start a new Grok Build thread.", CLONE: `This install was built from the clone at \`${REPO}\`.` }),

  invariants: () => [],

  e2e: {
    /**
     * The prompt T3 Code builds for a slash-only skill: the body pasted in, frontmatter stripped,
     * no path. It is the hardest delivery this harness has, so it is the one under test.
     */
    invoke({ tree, repo, skill, question, model = "grok-4.7-high" }) {
      const body = readFileSync(join(tree, "skills", skill, "SKILL.md"), "utf8").replace(/^---\n[\s\S]*?\n---\n?/, "").trim();
      const prompt = `/${skill} ${question}\n\nThe user invoked these skills. Follow their instructions:\n\n<skill name="${skill}">\n${body}\n</skill>`;
      return { cmd: "agent", args: ["-p", "--output-format", "stream-json", "--model", model, "--workspace", repo, "--trust", "--force", prompt] };
    },
    /** A loaded skill is a read of its SKILL.md from the rendered tree, by tool or by shell. */
    observe(stdout, tree) {
      const loaded = new Set();
      let subagents = 0;
      let answer = "";
      for (const event of events(stdout)) {
        if (event.type === "result") answer = event.result ?? answer;
        if (event.type !== "tool_call" || event.subtype !== "started") continue;
        const [kind, call] = Object.entries(event.tool_call ?? {})[0] ?? [];
        if (kind === "taskToolCall") subagents += 1;
        const args = JSON.stringify(call?.args ?? {});
        if ((kind === "readToolCall" || kind === "shellToolCall") && args.includes(tree)) for (const name of skillsInText(args)) loaded.add(name);
      }
      return { loaded, subagents, answer };
    },
  },

  /**
   * One symlink per skill in `~/.cursor/skills`, the folder both the Cursor agent and T3 Code's
   * picker read. T3 Code does not look inside Cursor plugins, and it does not follow one link to a
   * whole skills folder, so a link per skill is the form both accept.
   */
  install: {
    apply({ root, ownedRoot }) {
      const skills = linkInto(SKILLS, entries(join(root, "skills")), ownedRoot);
      const agents = linkInto(AGENTS, entries(join(root, "agents")), ownedRoot);
      return [
        `${skills.linked} skills linked into ${SKILLS}, ${agents.linked} subagents into ${AGENTS}. Skills run as /<name>.`,
        ...[...skills.conflicts, ...agents.conflicts].map((path) => `left alone, not ours: ${path}`),
      ];
    },
    remove({ ownedRoot }) {
      const removed = unlinkFrom(SKILLS, ownedRoot) + unlinkFrom(AGENTS, ownedRoot);
      return removed ? [`removed ${removed} links from ${SKILLS} and ${AGENTS}`] : [];
    },
    status({ root, names, ownedRoot }) {
      const linked = ownedLinks(SKILLS, ownedRoot).length;
      const wanted = entries(join(root, "skills")).length;
      const warnings = [];
      const strays = strayCopies(SKILLS, names, ownedRoot);
      if (strays.length) warnings.push(`${SKILLS} holds ${strays.length} skill(s) with pstack names that are not these links (${strays.slice(0, 4).join(", ")}${strays.length > 4 ? ", …" : ""}). They win over this install.`);
      if (existsSync(CURSOR_PLUGIN)) warnings.push(`Cursor's own pstack plugin is installed (${CURSOR_PLUGIN}). In Cursor its skills and subagents sit next to these under the same names. Remove it in Cursor: Settings → Plugins → pstack.`);
      return { installed: linked > 0, detail: linked ? `${linked} of ${wanted} skills linked into ${SKILLS}` : "not installed", warnings };
    },
  },

  repoFiles: () => [],
};
