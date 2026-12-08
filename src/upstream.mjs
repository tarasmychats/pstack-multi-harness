import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { REPO } from "./util.mjs";

const URL = "https://github.com/cursor/plugins";

/** What is vendored: pstack itself, and the three cursor-team-kit skills pstack calls by name. */
const COPIES = [
  "pstack/skills",
  "pstack/agents",
  "pstack/LICENSE",
  "pstack/README.md",
  "pstack/plugin.json",
  "cursor-team-kit/skills/deslop",
  "cursor-team-kit/skills/control-ui",
  "cursor-team-kit/skills/control-cli",
  "cursor-team-kit/LICENSE",
];

/**
 * Left out of the copy: upstream's own tests for a skill's scripts. No skill names them, and they
 * were two thirds of the files in every rendered tree.
 */
const SKIPPED = ["pstack/skills/statechart/scripts/test"];

function git(args) {
  const run = spawnSync("git", args, { encoding: "utf8" });
  if (run.status !== 0) throw new Error(`git ${args.join(" ")} failed:\n${run.stderr}`);
  return run.stdout.trim();
}

/**
 * Replaces the vendored copy with upstream at `ref`. It only copies: the build that follows is what
 * says whether the new text still compiles for every harness.
 */
export function updateUpstream(ref = "main", repo = REPO) {
  const before = JSON.parse(readFileSync(join(repo, "upstream/UPSTREAM.json"), "utf8"));
  const clone = mkdtempSync(join(tmpdir(), "pstack-upstream-"));
  try {
    git(["clone", "--quiet", "--filter=blob:none", URL, clone]);
    git(["-C", clone, "checkout", "--quiet", ref]);
    for (const path of COPIES) {
      rmSync(join(repo, "upstream", path), { recursive: true, force: true });
      cpSync(join(clone, path), join(repo, "upstream", path), { recursive: true });
    }
    for (const path of SKIPPED) rmSync(join(repo, "upstream", path), { recursive: true, force: true });
    const after = {
      repository: URL,
      commit: git(["-C", clone, "rev-parse", "HEAD"]),
      committed: git(["-C", clone, "log", "-1", "--format=%cI"]),
      pstackVersion: JSON.parse(readFileSync(join(clone, "pstack/plugin.json"), "utf8")).version,
      vendored: before.vendored,
      skipped: SKIPPED,
    };
    writeFileSync(join(repo, "upstream/UPSTREAM.json"), `${JSON.stringify(after, null, 2)}\n`);
    return { before, after };
  } finally {
    rmSync(clone, { recursive: true, force: true });
  }
}
