import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import claudeCode from "../harnesses/claude-code.mjs";
import codex from "../harnesses/codex.mjs";
import { linkInto, ownedLinks, strayCopies, unlinkFrom } from "../src/install.mjs";

function sandbox() {
  const home = mkdtempSync(join(tmpdir(), "pstack-install-"));
  const owned = join(home, "repo/dist");
  const target = join(home, "skills");
  for (const name of ["how", "why", "teach"]) mkdirSync(join(owned, "grok-build/skills", name), { recursive: true });
  const sources = ["how", "why", "teach"].map((name) => ({ name, path: join(owned, "grok-build/skills", name) }));
  return { home, owned, target, sources };
}

test("install links each skill and never replaces an entry it did not make", () => {
  const { home, owned, target, sources } = sandbox();
  mkdirSync(join(target, "why"), { recursive: true });
  writeFileSync(join(target, "why/SKILL.md"), "someone else's skill");
  symlinkSync("/somewhere/else/teach", join(target, "teach"));

  const result = linkInto(target, sources, owned);
  assert.equal(result.linked, 1);
  assert.deepEqual(result.conflicts.sort(), [join(target, "teach"), join(target, "why")]);
  assert.equal(readlinkSync(join(target, "how")), join(owned, "grok-build/skills/how"));
  assert.equal(readlinkSync(join(target, "teach")), "/somewhere/else/teach");
  assert.deepEqual(strayCopies(target, new Set(["how", "why", "teach"]), owned).sort(), ["teach", "why"]);
  rmSync(home, { recursive: true, force: true });
});

test("a second install drops links to skills upstream removed, and uninstall removes only its own", () => {
  const { home, owned, target, sources } = sandbox();
  mkdirSync(join(target, "mine"), { recursive: true });
  linkInto(target, sources, owned);
  assert.equal(linkInto(target, sources.slice(0, 2), owned).stale, 1);
  assert.deepEqual(ownedLinks(target, owned).sort(), ["how", "why"]);

  assert.equal(unlinkFrom(target, owned), 2);
  assert.ok(existsSync(join(target, "mine")));
  assert.deepEqual(ownedLinks(target, owned), []);
  rmSync(home, { recursive: true, force: true });
});

test("the Claude Code observer counts an accepted Skill call and reports a refused one", () => {
  const event = (role, content) => JSON.stringify({ type: role, message: { content } });
  const stdout = [
    event("assistant", [{ type: "tool_use", id: "a", name: "Skill", input: { skill: "pstack:how" } }]),
    event("user", [{ type: "tool_result", tool_use_id: "a", content: "Launching skill: pstack:how" }]),
    event("assistant", [{ type: "tool_use", id: "b", name: "Skill", input: { skill: "why" } }]),
    event("user", [{ type: "tool_result", tool_use_id: "b", content: "Skill why cannot be used with Skill tool due to disable-model-invocation" }]),
    event("assistant", [{ type: "tool_use", id: "c", name: "Bash", input: { command: "cd /tree/skills && cat unslop/SKILL.md" } }]),
    event("assistant", [{ type: "tool_use", id: "d", name: "Agent", input: {} }]),
    event("assistant", [{ type: "tool_use", id: "d", name: "Agent", input: {} }]),
  ].join("\n");
  const seen = claudeCode.e2e.observe(stdout, "/tree");
  assert.deepEqual([...seen.loaded].sort(), ["how", "unslop"]);
  assert.deepEqual(seen.refused, ["why"]);
  assert.equal(seen.subagents, 1);
});

test("the Codex observer counts skill files read from the tree and spawned agents", () => {
  const item = (value) => JSON.stringify({ type: "item.completed", item: value });
  const stdout = [
    item({ type: "command_execution", command: "cat /tree/skills/how/SKILL.md /tree/skills/why/SKILL.md" }),
    item({ type: "command_execution", command: "cat /elsewhere/skills/tdd/SKILL.md" }),
    item({ type: "command_execution", command: "/bin/zsh -lc 'cat .agents/skills/unslop/SKILL.md'" }),
    item({ type: "collab_tool_call", tool: "spawn_agent" }),
    item({ type: "collab_tool_call", tool: "wait" }),
  ].join("\n");
  const seen = codex.e2e.observe(stdout, "/tree");
  assert.deepEqual([...seen.loaded].sort(), ["how", "unslop", "why"], "the tree, or the copy of it an e2e run puts in the project");
  assert.equal(seen.subagents, 1);
});
