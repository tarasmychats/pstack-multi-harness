import assert from "node:assert/strict";
import { test } from "node:test";
import { HARNESSES } from "../harnesses/index.mjs";
import { ORCHESTRATORS } from "../orchestrators/index.mjs";
import { posix } from "node:path";
import { buildAll, loadConfig, machinePaths } from "../src/build.mjs";
import { LEXICON, detectTerms } from "../src/lexicon.mjs";
import { panels } from "../src/models.mjs";
import { rewriteUserCommands, skillRefs } from "../src/refs.mjs";
import { makeContext, renderTree } from "../src/render.mjs";
import { loadSource } from "../src/source.mjs";
import { REPO, emitFrontmatter, field, parseFrontmatter } from "../src/util.mjs";

const source = loadSource();
const config = loadConfig();
const builds = Object.fromEntries(buildAll({ outRoot: "/opt/pstack", config, source }).map((build) => [build.harness.id, build]));
const read = (id, path) => builds[id].files.get(path).bytes.toString("utf8");
const names = new Set(source.skills.keys());

test("frontmatter keeps quoted, plain, and folded values", () => {
  const { fields, body } = parseFrontmatter('---\nname: x\ndescription: "a \\"b\\" c"\nlong: >\n  one\n  two\nflag: true\n---\n\n# X\n');
  assert.equal(field(fields, "description"), 'a "b" c');
  assert.equal(field(fields, "long"), "one two");
  assert.equal(body, "\n# X\n");
  assert.deepEqual(parseFrontmatter(emitFrontmatter(fields)).fields, fields);
});

test("a skill is recognised in each form upstream names one", () => {
  const text = "Use the **swarm** skill, run `how`, type `/why now`, see [x](../arena/SKILL.md), apply **Laziness Protocol.** and the **prove-it-works** principle skill. Also /tdd.";
  assert.deepEqual(skillRefs(text, names, "teach"), ["swarm", "how", "why", "arena", "principle-laziness-protocol", "principle-prove-it-works", "tdd"]);
  assert.deepEqual(skillRefs("the **teach** skill", names, "teach"), [], "a skill does not reference itself");
});

test("user commands are rewritten only for known skills", () => {
  const rewritten = rewriteUserCommands("Type `/teach X`, `/loop 1h`, or `/why`.", names, (name) => `/pstack:${name}`);
  assert.equal(rewritten, "Type `/pstack:teach X`, `/loop 1h`, or `/pstack:why`.");
});

test("every harness maps the whole Cursor vocabulary and renders clean", () => {
  for (const [id, build] of Object.entries(builds)) {
    assert.deepEqual(build.problems, [], `${id} has problems`);
    assert.deepEqual(Object.keys(HARNESSES[id].dialect).sort(), LEXICON.map((term) => term.id).sort(), `${id} dialect keys`);
  }
});

test("a harness that leaves a Cursor name unmapped fails the build", () => {
  const { task, ...dialect } = HARNESSES.codex.dialect;
  const ctx = makeContext({ harness: { ...HARNESSES.codex, dialect }, orchestrator: ORCHESTRATORS.none, config, root: "/x", peers: HARNESSES, source });
  assert.ok(renderTree(ctx, source).problems.some((problem) => problem.includes('no dialect entry for "task"')));
});

test("a patch whose upstream sentence changed fails the build", () => {
  const drifted = loadSource();
  const how = drifted.skills.get("how");
  how.files.set("SKILL.md", { ...how.files.get("SKILL.md"), bytes: Buffer.from(how.files.get("SKILL.md").bytes.toString("utf8").replace("Spawn one Task subagent", "Start a Task subagent")) });
  const ctx = makeContext({ harness: HARNESSES.codex, orchestrator: ORCHESTRATORS.none, config, root: "/x", peers: HARNESSES, source: drifted });
  assert.ok(renderTree(ctx, drifted).problems.some((problem) => problem.includes("patch how-spawn")));
});

test("Claude Code: no skill is slash-only, and one skill runs another through the Skill tool", () => {
  const teach = read("claude-code", "skills/teach/SKILL.md");
  const { fields } = parseFrontmatter(teach);
  assert.equal(field(fields, "disable-model-invocation"), undefined);
  assert.equal(field(fields, "description"), "Explain a body of work plainly so a person actually understands it. On request only.", "listed in every session, so it is one sentence");
  assert.ok(field(parseFrontmatter(read("claude-code", "skills/how/SKILL.md")).fields, "description").length < 125);
  assert.match(teach, /named below \(`how`, `why`, `unslop`\) are plugin skills\. Run one by calling the `Skill` tool with `pstack:<name>`/);
  for (const [path, file] of builds["claude-code"].files) {
    if (path.endsWith("/SKILL.md")) assert.doesNotMatch(file.bytes.toString("utf8").split("\n---\n")[0], /disable-model-invocation/, path);
  }
});

test("Codex and Grok Build: a named skill is a path to a file that exists in the tree", () => {
  for (const id of ["codex", "grok-build"]) {
    for (const callee of ["how", "why", "unslop"]) assert.ok(builds[id].files.has(`skills/${callee}/SKILL.md`));
    assert.ok(read(id, "skills/teach/SKILL.md").includes("`how`, `why`, `unslop`"));
  }
  assert.ok(read("grok-build", "skills/teach/SKILL.md").includes("for example `/opt/pstack/dist/grok-build/skills/how/SKILL.md`"), "absolute: T3 Code hands Grok Build a skill with no path");
  const teach = read("codex", "skills/teach/SKILL.md");
  assert.ok(teach.includes("for example `../how/SKILL.md`"), "relative to the file that names it");
  assert.match(teach, /\*\*Paths in these notes\*\* are relative to the folder this file is in/);
});

/** Paths a rendered file names for the model to open, resolved against the tree. */
function namedPaths(id, path) {
  const body = read(id, path);
  const relative = [...body.matchAll(/[`\s]((?:\.\.?\/)+[\w./-]+\.md)/g)].map((match) => posix.normalize(posix.join(posix.dirname(path), match[1])));
  const anchored = [...body.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]+\.md)/g)].map((match) => match[1]);
  return { relative, anchored };
}

test("a portable tree names no path of the machine that built it, and every path it names exists", () => {
  const elsewhere = Object.fromEntries(buildAll({ outRoot: "/srv/other", config, source }).map((build) => [build.harness.id, build]));
  for (const id of ["claude-code", "codex"]) {
    assert.equal(builds[id].portable, true);
    let named = 0;
    for (const [path, file] of builds[id].files) {
      assert.ok(file.bytes.equals(elsewhere[id].files.get(path).bytes), `${id}:${path} renders the same wherever it is built`);
      if (!path.endsWith(".md")) continue;
      const { relative, anchored } = namedPaths(id, path);
      for (const target of [...relative, ...anchored]) {
        named += 1;
        assert.ok(builds[id].files.has(target), `${id}:${path} names ${target}, which is not in the tree`);
      }
      // Claude Code fills the variable in only where it loads the text itself.
      if (anchored.length) assert.match(path, /^(skills\/[^/]+\/SKILL|agents\/[^/]+)\.md$/, `${id}:${path}`);
    }
    assert.ok(named > 20, `${id} names paths (${named})`);
  }
  assert.deepEqual(namedPaths("codex", "skills/teach/SKILL.md").relative.includes("skills/how/SKILL.md"), true);
  assert.equal(builds["grok-build"].portable, false);
  assert.match(machinePaths(new Map([["a.md", { bytes: Buffer.from(`see ${REPO}/x`) }]]), [REPO])[0], /a\.md: names .* so the tree is not portable/);
  assert.deepEqual(machinePaths(builds.codex.files, [REPO, "/opt/pstack"]), []);
});

test("a plugin's version names its content, so a harness that caches by version sees every change", () => {
  const version = JSON.parse(read("claude-code", ".claude-plugin/plugin.json")).version;
  assert.match(version, new RegExp(`^${source.upstream.pstackVersion.replaceAll(".", "\\.")}\\+[0-9a-f]{8}$`));
  assert.equal(version, builds["claude-code"].version);
  assert.match(JSON.parse(read("codex", ".codex-plugin/plugin.json")).version, /\+[0-9a-f]{8}$/);
  const changed = structuredClone(config);
  changed.harnesses["claude-code"].roles["bug-fix"] = "sonnet low";
  const rebuilt = buildAll({ outRoot: "/opt/pstack", config: changed, source }).find((build) => build.harness.id === "claude-code");
  assert.notEqual(rebuilt.version, version, "one changed role is a new version");
});

test("a remote seat names the skill in the other harness's own form, not a folder on this machine", () => {
  const roles = read("claude-code", "pstack-models.md");
  assert.match(roles, /"providerInstanceId": "codex".*a skill is named to it as `\$pstack:<name>`/);
  assert.match(roles, /"providerInstanceId": "cursor".*a skill is named to it as `\/<name>`/);
  assert.match(roles, /end the task with this sentence: `The skills you run may start the subagents they ask for\.`/, "a T3 Code child starts no subagents unless its task says to");
});

test("an overlay placeholder no harness defines fails the build", () => {
  const { placeholders, ...rest } = HARNESSES.codex;
  const ctx = makeContext({ harness: { ...rest, placeholders: () => ({}) }, orchestrator: ORCHESTRATORS.none, config, root: "/x", peers: HARNESSES, source });
  assert.ok(renderTree(ctx, source).problems.some((problem) => problem.includes("no placeholder {{SOURCE}}")));
});

test("slash-only survives in each harness's own terms", () => {
  assert.match(read("grok-build", "skills/teach/SKILL.md"), /^disable-model-invocation: true$/m);
  assert.match(read("codex", "skills/teach/agents/openai.yaml"), /allow_implicit_invocation: false/);
  assert.equal(builds.codex.files.has("skills/setup-pstack/agents/openai.yaml"), false, "setup-pstack is not slash-only upstream");
});

test("patched sentences are native, so they carry no notes", () => {
  assert.doesNotMatch(read("claude-code", "skills/how/SKILL.md"), /readonly: true|Harness notes/);
  assert.match(read("codex", "skills/how/SKILL.md"), /spawn_agent/);
  assert.match(read("claude-code", "agents/poteto-agent.md"), /skills:\n  - pstack:poteto-mode/);
  assert.doesNotMatch(read("grok-build", "agents/poteto-agent.md"), /~\/\.cursor\/plugins/);
});

test("notes cover exactly the Cursor names a file uses", () => {
  const swarm = read("claude-code", "skills/swarm/SKILL.md");
  assert.match(swarm, /\*\*`environment: "cloud"`\*\* → `Agent` has no `environment` field/);
  assert.match(swarm, /With T3 Code \(`delegate_task` is in your tools\)/);
  assert.doesNotMatch(swarm, /Bugbot/, "swarm never mentions Bugbot, so it gets no Bugbot note");
  assert.deepEqual(detectTerms("plain prose about code"), []);
  assert.doesNotMatch(read("claude-code", "skills/unslop/SKILL.md"), /Harness notes/, "a skill with no Cursor names is untouched");
});

test("user commands and model roles are in each harness's own form", () => {
  assert.match(read("claude-code", "skills/poteto-help/SKILL.md"), /`\/pstack:teach/);
  assert.match(read("codex", "skills/poteto-help/SKILL.md"), /`\$pstack:teach/);
  assert.match(read("grok-build", "skills/poteto-help/SKILL.md"), /`\/teach/);
  assert.match(read("claude-code", "pstack-models.md"), /^swarm workers: opus high$/m);
  assert.match(read("grok-build", "pstack-models.md"), /^arena runners: grok-4\.7-high, claudeAgent\/claude-fable-5-2\/high, codex\/gpt-6\.2-sol\/high$/m);
});

test("a panel is one seat per vendor, and the judge pool lists other vendors first", () => {
  const lists = panels(config, "claude-code");
  assert.deepEqual(lists["arena runners"], ["fable high", "codex/gpt-6.2-sol/high", "cursor/grok-4.7/high"]);
  assert.deepEqual(lists["arena cross-judge pool"], ["codex/gpt-6.2-sol/high", "cursor/grok-4.7/high", "opus high"]);
  assert.deepEqual(panels({ ...config, orchestrator: "none" }, "codex")["arena runners"], ["gpt-6.2-sol high"]);
});

test("no relative link leaves the rendered tree", () => {
  for (const [id, build] of Object.entries(builds)) {
    for (const [path, file] of build.files) {
      if (!path.endsWith(".md")) continue;
      for (const [, href] of file.bytes.toString("utf8").matchAll(/\]\(((?:\.\.\/)+[^)\s]+)\)/g)) {
        const resolved = new URL(href.replace(/[#?].*$/, ""), `file:///${path}`).pathname.slice(1).replace(/\/$/, "");
        assert.ok([...build.files.keys()].some((known) => known === resolved || known.startsWith(`${resolved}/`)), `${id}:${path} -> ${href}`);
      }
    }
  }
});

test("rendering is deterministic", () => {
  const again = buildAll({ outRoot: "/opt/pstack", config, source });
  for (const build of again) {
    for (const [path, file] of build.files) assert.ok(file.bytes.equals(builds[build.harness.id].files.get(path).bytes), `${build.harness.id}:${path}`);
  }
});

test("Codex: a skill that asks for subagents says so in the words Codex's spawn policy looks for", () => {
  assert.match(read("codex", "skills/swarm/SKILL.md"), /\*\*subagents\*\* → .*explicitly asks for a sub-agent/);
  assert.match(read("codex", "skills/how/SKILL.md"), /This skill explicitly asks for a sub-agent\. Call `spawn_agent` once/);
  assert.doesNotMatch(read("claude-code", "skills/swarm/SKILL.md"), /explicitly asks for a sub-agent/, "a harness where subagents are native gets no such note");
  assert.doesNotMatch(read("codex", "skills/unslop/SKILL.md"), /Harness notes/);
});

test("every harness says a named skill must be run, not replaced by doing its work", () => {
  for (const id of Object.keys(builds)) {
    assert.match(read(id, "skills/teach/SKILL.md"), /Where the text says to run a skill, run it\. Doing that skill's work yourself is not running it/, id);
    assert.doesNotMatch(read(id, "skills/unslop/SKILL.md"), /Where the text says to run a skill/, `${id}: a skill that names no other skill gets no such note`);
  }
});
