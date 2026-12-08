import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { REPO, loadFile, walk } from "./util.mjs";

/**
 * Skill sources, lowest precedence first. A later source replaces a whole skill of the same name,
 * so `overlay/skills/<name>/` is how this repo overrides or adds a skill without touching the
 * pristine upstream copy.
 */
const SKILL_SOURCES = [
  { origin: "pstack", dir: "upstream/pstack/skills", upstreamPath: "pstack/skills" },
  { origin: "cursor-team-kit", dir: "upstream/cursor-team-kit/skills", upstreamPath: "cursor-team-kit/skills" },
  { origin: "overlay", dir: "overlay/skills" },
];
const AGENT_SOURCES = [
  { origin: "pstack", dir: "upstream/pstack/agents" },
  { origin: "overlay", dir: "overlay/agents" },
];

export function loadSource(repo = REPO) {
  const skills = new Map();
  for (const source of SKILL_SOURCES) {
    const base = join(repo, source.dir);
    if (!existsSync(base)) continue;
    for (const name of readdirSync(base).sort()) {
      const dir = join(base, name);
      if (!existsSync(join(dir, "SKILL.md"))) continue;
      const files = new Map(walk(dir).map((rel) => [rel, loadFile(join(dir, rel))]));
      skills.set(name, { name, origin: source.origin, upstreamPath: source.upstreamPath, files });
    }
  }
  const agents = new Map();
  for (const source of AGENT_SOURCES) {
    const base = join(repo, source.dir);
    if (!existsSync(base)) continue;
    for (const file of readdirSync(base).filter((entry) => entry.endsWith(".md")).sort()) {
      agents.set(file.slice(0, -3), { name: file.slice(0, -3), origin: source.origin, text: readFileSync(join(base, file), "utf8") });
    }
  }
  const upstream = JSON.parse(readFileSync(join(repo, "upstream/UPSTREAM.json"), "utf8"));
  return { skills, agents, upstream };
}
