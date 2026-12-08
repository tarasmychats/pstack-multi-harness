import { field, setField } from "../src/util.mjs";

/** Notes that read the same in every harness that is not Cursor. */
export const skipLine = (title) =>
  `write one line in your reply, \`Skipped in ${title}: <step>. <reason>.\`, and go on to the next step. Do not stop, ask, or retry. If a later step needs what the skipped step made, leave a placeholder and name it in the line.`;

export const common = (title) => ({
  bugbot: `this repo has Bugbot only if its check or comments appear on the PR. Then its comments are ordinary review threads: triage each on its merits. For a step that starts, waits for, or configures Bugbot on a PR without it, ${skipLine(title)}`,
  automations: `Cursor Automations, routines, and their webhooks do not exist here. For a step that needs one, ${skipLine(title)}`,
  prTool: "use the forge CLI, such as `gh pr create`.",
  fileAttachments: "list the file paths in the brief.",
});

/**
 * Said wherever one skill names another. In T3 Code, at low effort, a model reads "run `how`" as a
 * suggestion: it reasons that the code is small or its effort is limited, and does the work itself.
 */
export const MUST_RUN =
  "Where the text says to run a skill, run it. Doing that skill's work yourself is not running it, and a small task or a low effort setting is no reason to skip it.";

export const isSlashOnly = (fields) => String(field(fields, "disable-model-invocation")) === "true";

/** Drops the frontmatter keys only Cursor reads. */
export const withoutCursorKeys = (fields) => ["icon", "color"].reduce((next, key) => setField(next, key), fields);

export const pluginManifest = (ctx, extra = {}) => ({
  name: "pstack",
  version: ctx.upstream.pstackVersion,
  description: `pstack ${ctx.upstream.pstackVersion} by Lauren Tan, compiled for ${ctx.harness.title} by pstack-multi-harness.`,
  author: { name: "Lauren Tan" },
  homepage: "https://github.com/cursor/plugins/tree/main/pstack",
  license: "MIT",
  ...extra,
});

/** Values an overlay skill can interpolate as `{{KEY}}`. */
export const basePlaceholders = (ctx, repo) => ({
  HARNESS: ctx.harness.title,
  ROOT: ctx.root,
  REPO: repo,
  MODELS: ctx.modelsPath,
  CONFIG: `${repo}/config/pstack.config.json`,
  INSTALL: `node ${repo}/bin/pstack.mjs install`,
});
