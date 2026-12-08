import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { REPO } from "../src/util.mjs";
import { SCENARIOS } from "./scenarios.mjs";

const RUNS = join(REPO, "e2e/.runs");

/** A throwaway clone, so a run can never change the repository it reads. */
export function scratchClone(sourceRepo, stamp) {
  const target = join(RUNS, stamp, "repo");
  rmSync(target, { recursive: true, force: true });
  mkdirSync(join(RUNS, stamp), { recursive: true });
  const clone = spawnSync("git", ["clone", "--quiet", sourceRepo, target], { encoding: "utf8" });
  if (clone.status !== 0) throw new Error(`git clone failed: ${clone.stderr}`);
  const origin = spawnSync("git", ["-C", sourceRepo, "remote", "get-url", "origin"], { encoding: "utf8" }).stdout.trim();
  if (origin) spawnSync("git", ["-C", target, "remote", "set-url", "origin", origin]);
  return target;
}

export function runScenario({ harness, tree, repo, scenario, stamp, timeoutMs = 20 * 60_000 }) {
  if (!existsSync(join(tree, "skills", scenario.skill, "SKILL.md"))) throw new Error(`${harness.id}: ${tree} is not built. Run: node bin/pstack.mjs build`);
  const invocation = harness.e2e.invoke({ tree, repo, skill: scenario.skill, question: scenario.question });
  const started = Date.now();
  const run = spawnSync(invocation.cmd, invocation.args, { cwd: repo, encoding: "utf8", input: "", maxBuffer: 512 * 1024 * 1024, timeout: timeoutMs });
  const log = join(RUNS, stamp, `${harness.id}-${scenario.id}.jsonl`);
  writeFileSync(log, `${run.stdout ?? ""}\n${run.stderr ? `STDERR ${run.stderr}` : ""}`);
  return { ...judge({ harness, tree, scenario, stdout: run.stdout ?? "", status: run.status ?? run.signal }), seconds: Math.round((Date.now() - started) / 1000), log };
}

/** Judges a saved log again, so a change to an observer needs no new run. */
export function replayScenario({ harness, tree, scenario, log }) {
  return { ...judge({ harness, tree, scenario, stdout: readFileSync(log, "utf8"), status: 0 }), seconds: 0, log };
}

function judge({ harness, tree, scenario, stdout, status }) {
  const observed = harness.e2e.observe(stdout, tree);
  const missing = scenario.expect.filter((name) => !observed.loaded.has(name));
  const failures = [
    ...(status === 0 ? [] : [`exit ${status}`]),
    ...missing.map((name) => `never loaded \`${name}\``),
    ...(scenario.expectSubagent && observed.subagents === 0 ? ["spawned no subagent"] : []),
  ];
  return { harness: harness.id, scenario: scenario.id, ok: failures.length === 0, failures, loaded: [...observed.loaded].sort(), subagents: observed.subagents, refused: observed.refused ?? [], answer: observed.answer };
}

export const scenarioById = (id) => SCENARIOS.find((scenario) => scenario.id === id);

/** JSON lines from a harness's event stream; anything that is not JSON is skipped. */
export function events(stdout) {
  return stdout.split("\n").flatMap((line) => {
    if (!line.startsWith("{")) return [];
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
}

/** Every `<name>/SKILL.md` in a tool call's arguments, so `cd skills && cat how/SKILL.md` counts too. */
export const skillsInText = (value) => [...String(value).matchAll(/([a-z0-9][a-z0-9-]*)\/SKILL\.md/g)].map((match) => match[1]);
