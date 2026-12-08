import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { HARNESSES } from "../harnesses/index.mjs";
import { ORCHESTRATORS } from "../orchestrators/index.mjs";
import { makeContext, renderTree } from "./render.mjs";
import { loadSource } from "./source.mjs";
import { REPO, loadFile, walk } from "./util.mjs";

export const DIST = "dist";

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

/**
 * Renders every enabled harness in memory. `distRoot` is where the trees will live, and it is baked
 * into the rendered text, so a tree is valid only on the machine and at the path it was built for.
 */
export function buildAll({ repo = REPO, distRoot = join(repo, DIST), config = loadConfig(repo), source = loadSource(repo) } = {}) {
  const trees = Object.fromEntries(Object.keys(config.harnesses).map((id) => [id, join(distRoot, id)]));
  return enabledHarnesses(config).map((harness) => {
    const ctx = makeContext({ harness, orchestrator: ORCHESTRATORS[config.orchestrator], config, root: trees[harness.id], trees, source });
    const { files, problems } = renderTree(ctx, source);
    return { harness, ctx, root: trees[harness.id], files, problems: [...problems, ...harness.invariants(files)] };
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

/** Marketplace manifests live in the repo, outside dist, because a harness registers the repo. */
export function writeRepoFiles(builds, repo = REPO) {
  for (const { harness } of builds) {
    for (const file of harness.repoFiles(DIST)) {
      mkdirSync(dirname(join(repo, file.path)), { recursive: true });
      writeFileSync(join(repo, file.path), file.text);
    }
  }
}
