#!/usr/bin/env node
import { join, resolve } from "node:path";
import { replayScenario, runScenario, scenarioById, scratchClone } from "../e2e/run.mjs";
import { SCENARIOS } from "../e2e/scenarios.mjs";
import { DIST, buildAll, drift, treePath, writeRepoFiles, writeTree } from "../src/build.mjs";
import { updateUpstream } from "../src/upstream.mjs";
import { REPO } from "../src/util.mjs";

const [command = "help", ...args] = process.argv.slice(2);

/** `--name value` options; a repeated option collects into a list. */
function option(name) {
  const values = args.flatMap((arg, index) => (arg === `--${name}` ? [args[index + 1]] : []));
  return values.length > 1 ? values : values[0];
}
const list = (value) => (value === undefined ? [] : [value].flat());

function report(builds) {
  let failed = false;
  for (const { harness, files, problems } of builds) {
    const skills = [...files.keys()].filter((path) => path.endsWith("/SKILL.md")).length;
    console.log(`${problems.length ? "FAIL" : "ok  "} ${harness.id}: ${skills} skills, ${files.size} files`);
    for (const problem of problems) console.log(`     ${problem}`);
    failed ||= problems.length > 0;
  }
  return failed;
}

/** `--harness <id>` narrows a command to those harnesses. */
function selected(builds) {
  const wanted = list(option("harness"));
  return builds.filter(({ harness }) => wanted.length === 0 || wanted.includes(harness.id));
}

/** Where a tree lives, and the folder a link must point into to count as this tool's own. */
const place = ({ root, ctx, version }) => ({ root, repo: REPO, names: ctx.names, version, ownedRoot: join(REPO, DIST) });

function step({ harness }, verb, run) {
  try {
    for (const line of run()) console.log(`ok   ${harness.id}: ${line}`);
    return false;
  } catch (error) {
    console.log(`FAIL ${harness.id}: ${verb} failed. ${error.message}`);
    return true;
  }
}

function fail(message) {
  console.error(message);
  process.exit(2);
}

const commands = {
  build() {
    const builds = buildAll();
    if (report(builds)) process.exit(1);
    for (const { root, files } of builds) writeTree(root, files);
    writeRepoFiles(builds);
  },
  /** `--plugins` is the check for a commit: the committed trees must be what the sources render to. */
  check() {
    const builds = buildAll();
    let failed = report(builds);
    const compared = args.includes("--dist") ? builds : args.includes("--plugins") ? builds.filter((build) => build.portable) : [];
    for (const { harness, root, files } of compared) {
      const changed = drift(root, files);
      if (changed.length === 0) continue;
      failed = true;
      console.log(`FAIL ${harness.id}: ${treePath(harness)} is out of date (${changed.length} paths, first: ${changed[0]}). Run: node bin/pstack.mjs build`);
    }
    if (failed) process.exit(1);
  },
  /**
   * Runs scenarios for real in each harness against a throwaway clone of `--repo`.
   * `--tree <path>` points one harness at another plugin tree, such as upstream's, for a baseline.
   * `--replay <log>` judges a saved log again and runs nothing.
   */
  e2e() {
    const sourceRepo = option("repo");
    const replay = option("replay");
    if (!sourceRepo && !replay) fail("e2e needs --repo <path to a git repository to ask about>, or --replay <log>");
    const question = option("question");
    const scenarios = (list(option("scenario")).length ? list(option("scenario")).map(scenarioById) : [SCENARIOS[0]]).map((scenario) => (question ? { ...scenario, question } : scenario));
    if (scenarios.includes(undefined)) fail(`unknown scenario. Known: ${SCENARIOS.map((scenario) => scenario.id).join(", ")}`);
    const builds = selected(buildAll());
    const stamp = option("label") ?? new Date().toISOString().replace(/[:.]/g, "-");
    let failed = false;
    for (const { harness, root } of builds) {
      for (const scenario of scenarios) {
        const tree = option("tree") ? resolve(option("tree")) : root;
        const run = `${stamp}/${harness.id}-${scenario.id}`;
        const result = replay
          ? replayScenario({ harness, tree, scenario, log: resolve(replay) })
          : runScenario({ harness, tree, repo: scratchClone(resolve(sourceRepo), run), scenario, stamp: run });
        failed ||= !result.ok;
        console.log(`${result.ok ? "PASS" : "FAIL"} ${harness.id} ${scenario.id} (${result.seconds}s): loaded [${result.loaded.join(", ")}], ${result.subagents} subagent(s)`);
        if (result.refused.length) console.log(`     the harness refused to load: ${result.refused.join(", ")}`);
        for (const failure of result.failures) console.log(`     ${failure}`);
        console.log(`     log: ${result.log}`);
      }
    }
    if (failed) process.exit(1);
  },
  /** Builds, then registers each tree with its harness. `--harness <id>` limits it to one. */
  install() {
    const builds = selected(buildAll());
    if (report(builds)) process.exit(1);
    for (const { root, files } of builds) writeTree(root, files);
    writeRepoFiles(builds);
    let failed = false;
    for (const build of builds) failed = step(build, "install", () => build.harness.install.apply(place(build))) || failed;
    console.log(failed ? "\nSome harnesses were not installed. See above." : "\nStart a new session in each harness to pick up the skills. Check with: node bin/pstack.mjs doctor");
    if (failed) process.exit(1);
  },
  uninstall() {
    let failed = false;
    for (const build of selected(buildAll())) {
      failed = step(build, "uninstall", () => {
        const lines = build.harness.install.remove(place(build));
        return lines.length ? lines : ["nothing to remove"];
      }) || failed;
    }
    if (failed) process.exit(1);
  },
  /** Says, per harness, whether the tree is built, current, and installed, and what else answers to pstack's names. */
  doctor() {
    let failed = false;
    for (const build of selected(buildAll())) {
      const stale = drift(build.root, build.files).length;
      const status = build.harness.install.status(place(build));
      const problems = [...build.problems, ...(stale ? [`${treePath(build.harness)} is out of date (${stale} paths). Run: node bin/pstack.mjs install`] : []), ...(status.installed ? [] : ["not installed. Run: node bin/pstack.mjs install"])];
      failed ||= problems.length > 0;
      console.log(`${problems.length ? "FAIL" : "ok  "} ${build.harness.id}: ${status.detail}`);
      for (const problem of problems) console.log(`     ${problem}`);
      for (const warning of status.warnings) console.log(`     warning: ${warning}`);
    }
    if (failed) process.exit(1);
  },
  /** Pulls upstream at a branch, tag, or commit (default `main`) into upstream/, then checks that it still compiles. */
  "update-upstream"() {
    const { before, after } = updateUpstream(args.find((arg) => !arg.startsWith("--")) ?? "main");
    console.log(`upstream: pstack ${before.pstackVersion} (${before.commit.slice(0, 9)}) → ${after.pstackVersion} (${after.commit.slice(0, 9)})`);
    if (report(buildAll())) {
      console.log("\nUpstream changed text this build depends on. Fix each line above (src/lexicon.mjs, patches.mjs, harnesses/*.mjs), then run: node bin/pstack.mjs install");
      process.exit(1);
    }
    console.log("\nCompiles for every harness. Review `git diff upstream/`, then run: node bin/pstack.mjs install");
  },
  help() {
    console.log(
      [
        "usage: node bin/pstack.mjs <command>",
        "",
        "  build                     render every enabled harness: plugins/<id> when its tree is portable, dist/<id> when not",
        "  check [--plugins|--dist]  render in memory and report problems; --plugins also compares with the committed",
        "                            trees in plugins/, --dist with every tree on disk",
        "  install [--harness id]    build, then install each tree into its harness from this clone",
        "  uninstall [--harness id]  remove what install registered",
        "  doctor                    built? current? installed? what else answers to pstack's names?",
        "  update-upstream [ref]     vendor cursor/plugins at ref (default main) and check it compiles",
        "  e2e --repo <git repo> [--harness id] [--scenario id] [--question text] [--label name] [--tree path]",
        "                            run a skill for real in each harness and check which skills it loaded",
        "  e2e --replay <log> --harness id [--scenario id] [--tree path]",
        "                            judge a saved log again",
      ].join("\n"),
    );
  },
};

if (!commands[command]) {
  commands.help();
  process.exit(2);
}
await commands[command]();
