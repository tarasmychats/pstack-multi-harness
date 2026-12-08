import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readdirSync, readlinkSync, rmSync, symlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const HOME = homedir();

/** Runs a harness's own CLI. A missing CLI reads as a failed command, not a crash. */
export function cli(cmd, args) {
  const run = spawnSync(cmd, args, { encoding: "utf8", input: "" });
  const out = `${run.stdout ?? ""}${run.stderr ?? ""}`.trim();
  return { ok: run.status === 0, out, missing: run.error?.code === "ENOENT" };
}

/** Runs a step that has to work, and says which one did not. */
export function must(cmd, args) {
  const run = cli(cmd, args);
  if (run.missing) throw new Error(`\`${cmd}\` is not on PATH`);
  if (!run.ok) throw new Error(`\`${cmd} ${args.join(" ")}\` failed:\n${run.out}`);
  return run.out;
}

export function cliJson(cmd, args) {
  const run = cli(cmd, args);
  if (!run.ok) return undefined;
  try {
    return JSON.parse(run.out.slice(run.out.search(/[[{]/)));
  } catch {
    return undefined;
  }
}

const linkTarget = (path) => {
  try {
    return lstatSync(path).isSymbolicLink() ? readlinkSync(path) : undefined;
  } catch {
    return undefined;
  }
};

/** Names in `dir` that are symlinks into `ownedRoot`: the only entries this tool may touch. */
export function ownedLinks(dir, ownedRoot) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => linkTarget(join(dir, name))?.startsWith(`${ownedRoot}/`));
}

/**
 * Links each source into `dir` under its name. An entry that is there already and is not one of
 * ours is left alone and returned as a conflict, because it is someone else's file.
 */
export function linkInto(dir, sources, ownedRoot) {
  mkdirSync(dir, { recursive: true });
  const conflicts = [];
  let linked = 0;
  for (const { name, path } of sources) {
    const target = join(dir, name);
    const current = linkTarget(target);
    if (current === undefined && existsSync(target)) {
      conflicts.push(target);
      continue;
    }
    if (current !== undefined && !current.startsWith(`${ownedRoot}/`)) {
      conflicts.push(target);
      continue;
    }
    rmSync(target, { force: true });
    symlinkSync(path, target);
    linked += 1;
  }
  const wanted = new Set(sources.map(({ name }) => name));
  const stale = ownedLinks(dir, ownedRoot).filter((name) => !wanted.has(name));
  for (const name of stale) rmSync(join(dir, name), { force: true });
  return { linked, conflicts, stale: stale.length };
}

export function unlinkFrom(dir, ownedRoot) {
  const names = ownedLinks(dir, ownedRoot);
  for (const name of names) rmSync(join(dir, name), { force: true });
  return names.length;
}

/** Skill folders in `dir` that carry a pstack skill's name and were not put there by this tool. */
export function strayCopies(dir, names, ownedRoot) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => names.has(name) && !linkTarget(join(dir, name))?.startsWith(`${ownedRoot}/`));
}
