import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { HARNESSES } from "../harnesses/index.mjs";
import { ORCHESTRATORS } from "../orchestrators/index.mjs";
import { makeContext, renderTree } from "./render.mjs";
import { loadSource } from "./source.mjs";
import { REPO, loadFile, walk } from "./util.mjs";

/** Trees with this machine's paths in them. Built per machine, ignored by git. */
export const DIST = "dist";
/** Portable trees. They are committed, because a marketplace serves what the repository holds. */
export const PLUGINS = "plugins";

/** Where a harness's tree lives in the repository. A harness that anchors its paths is portable. */
export const treePath = (harness) => `${harness.anchor ? PLUGINS : DIST}/${harness.id}`;

export function loadConfig(repo = REPO) {
  const config = JSON.parse(readFileSync(join(repo, "config/pstack.config.json"), "utf8"));
  if (!ORCHESTRATORS[config.orchestrator]) throw new Error(`config: unknown orchestrator "${config.orchestrator}"`);
  for (const id of Object.keys(config.harnesses)) if (!HARNESSES[id]) throw new Error(`config: unknown harness "${id}"`);
  return config;
}

export const enabledHarnesses = (config) =>
  Object.entries(config.harnesses)
    .filter(([, settings]) => settings.enabled)
    .map(([id]) => HARNESSES[id]);

/** Files of a portable tree that name a folder of this machine. One such path and the tree works nowhere else. */
export function machinePaths(files, folders) {
  const problems = [];
  for (const [path, file] of files) {
    const found = folders.find((folder) => file.bytes.includes(folder));
    if (found) problems.push(`${path}: names ${found}, a path on this machine, so the tree is not portable`);
  }
  return problems;
}

/**
 * Renders every enabled harness in memory. `outRoot` is the folder the trees will live under. A
 * tree under `dist/` has that location baked into its text. A tree under `plugins/` must not.
 */
export function buildAll({ repo = REPO, outRoot = repo, config = loadConfig(repo), source = loadSource(repo) } = {}) {
  return enabledHarnesses(config).map((harness) => {
    const root = join(outRoot, treePath(harness));
    const ctx = makeContext({ harness, orchestrator: ORCHESTRATORS[config.orchestrator], config, root, peers: HARNESSES, source });
    const { files, problems, version } = renderTree(ctx, source);
    const leaks = harness.anchor ? machinePaths(files, [...new Set([outRoot, repo, homedir()])]) : [];
    return { harness, ctx, root, version, portable: Boolean(harness.anchor), files, problems: [...problems, ...harness.invariants(files), ...leaks] };
  });
}

export function writeTree(root, files) {
  rmSync(root, { recursive: true, force: true });
  for (const [path, { bytes, executable }] of files) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
    chmodSync(target, executable ? 0o755 : 0o644);
  }
}

/** Paths where the tree on disk differs from a fresh render. */
export function drift(root, files) {
  const onDisk = new Map(existsSync(root) ? walk(root).map((path) => [path, loadFile(join(root, path))]) : []);
  return [...new Set([...files.keys(), ...onDisk.keys()])].sort().filter((path) => {
    const [want, have] = [files.get(path), onDisk.get(path)];
    return !want || !have || !want.bytes.equals(have.bytes) || want.executable !== have.executable;
  });
}

/** Marketplace manifests live at the repo root, because a harness registers the repository and looks for them there. */
export function writeRepoFiles(builds, repo = REPO) {
  for (const { harness } of builds) {
    for (const file of harness.repoFiles(treePath(harness))) {
      mkdirSync(dirname(join(repo, file.path)), { recursive: true });
      writeFileSync(join(repo, file.path), file.text);
    }
  }
}
