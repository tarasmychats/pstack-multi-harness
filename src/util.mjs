import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");

const SKIP = new Set([".DS_Store", "node_modules"]);

/** Every file under `dir`, as paths relative to it, sorted. */
export function walk(dir, prefix = "") {
  return readdirSync(dir)
    .filter((name) => !SKIP.has(name))
    .sort()
    .flatMap((name) => {
      const rel = prefix ? `${prefix}/${name}` : name;
      return statSync(join(dir, name)).isDirectory() ? walk(join(dir, name), rel) : [rel];
    });
}

export function loadFile(path) {
  const bytes = readFileSync(path);
  return { bytes, executable: (statSync(path).mode & 0o111) !== 0 };
}

/**
 * Frontmatter as ordered [key, value] pairs with values unquoted. Indented lines continue the
 * previous value, which is enough for the plain and folded scalars pstack uses.
 */
export function parseFrontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { fields: [], body: text };
  const fields = [];
  for (const line of match[1].split("\n")) {
    const pair = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (pair) fields.push([pair[1], pair[2]]);
    else if (fields.length && /^\s+\S/.test(line)) {
      const last = fields[fields.length - 1];
      last[1] = /^[>|][+-]?$/.test(last[1]) ? line.trim() : `${last[1]} ${line.trim()}`;
    }
  }
  return { fields: fields.map(([key, raw]) => [key, unquote(raw)]), body: text.slice(match[0].length) };
}

function unquote(raw) {
  const value = raw.trim();
  if (value.startsWith('"')) {
    try {
      return JSON.parse(value);
    } catch {
      return value.slice(1, -1);
    }
  }
  if (value.startsWith("'")) return value.slice(1, -1).replaceAll("''", "'");
  return value;
}

const PLAIN = /^(true|false|[A-Za-z0-9_.-]+)$/;

export function emitFrontmatter(fields) {
  const lines = fields.map(([key, value]) => {
    if (Array.isArray(value)) return `${key}:\n${value.map((item) => `  - ${item}`).join("\n")}`;
    return `${key}: ${PLAIN.test(String(value)) ? value : JSON.stringify(String(value))}`;
  });
  return `---\n${lines.join("\n")}\n---\n`;
}

export const field = (fields, key) => fields.find(([name]) => name === key)?.[1];

export function setField(fields, key, value) {
  const next = fields.filter(([name]) => name !== key);
  if (value !== undefined) next.push([key, value]);
  return next;
}

/** Longest names first, so `ketchup-video` wins over `ketchup` in an alternation. */
export function alternation(names) {
  return [...names]
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
}
