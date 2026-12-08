import { alternation } from "./util.mjs";

const kebab = (title) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

/**
 * The other skills a markdown file names, in order of first mention. pstack names a skill five
 * ways: `**name**`, `` `name` ``, `` `/name` ``, a link into `../name/`, and a bold title that is a
 * principle's name ("**Laziness Protocol.**" or "the **prove-it-works** principle skill").
 */
export function skillRefs(text, names, self) {
  const alt = alternation(names);
  const found = new Map();
  const note = (name, index) => {
    if (name !== self && names.has(name) && !found.has(name)) found.set(name, index);
  };
  const patterns = [
    new RegExp(`\\*\\*(${alt})\\*\\*`, "g"),
    new RegExp("`/?(" + alt + ")(?: [^`]*)?`", "g"),
    new RegExp(`\\]\\((?:\\.\\./)+(?:skills/)?(${alt})/`, "g"),
    new RegExp(`(?<=^|[\\s(])/(${alt})(?=$|[\\s.,;:)])`, "gm"),
  ];
  for (const pattern of patterns) for (const match of text.matchAll(pattern)) note(match[1], match.index);
  for (const match of text.matchAll(/\*\*([^*\n]{3,60}?)\.?\*\*/g)) {
    const slug = kebab(match[1]);
    note(`principle-${slug}`, match.index);
  }
  return [...found].sort((a, b) => a[1] - b[1]).map(([name]) => name);
}

/** `` `/name` `` and `` `/name args` `` become the command a user types in this harness. */
export function rewriteUserCommands(text, names, userCommand) {
  const pattern = new RegExp("`/(" + alternation(names) + ")((?: [^`]*)?)`", "g");
  return text.replace(pattern, (whole, name, rest) => {
    const command = userCommand(name);
    return command === `/${name}` ? whole : `\`${command}${rest}\``;
  });
}
