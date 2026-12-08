/**
 * Sentences rewritten into a harness's own words. The notes block already covers every Cursor name,
 * so a patch is only worth adding on a path that runs constantly or where the Cursor wording is
 * wrong for the harness and not merely foreign.
 *
 * `find` is exact upstream text and must occur exactly once in `file`, or the build fails. That is
 * the point: when upstream rewrites a patched sentence, the build says so instead of shipping the
 * Cursor wording. A harness with no entry in `replace` keeps the upstream sentence and its notes.
 */
const readSkill = (name) => (ctx) => `\`${ctx.skillPath(name)}\``;

export const PATCHES = [
  {
    id: "how-spawn",
    file: "skills/how/SKILL.md",
    find: "Spawn one Task subagent with `subagent_type: generalPurpose` and `readonly: true` that explores and explains in one pass.",
    replace: {
      "claude-code": () =>
        'Spawn one subagent with the `Agent` tool and `subagent_type: "general-purpose"` that explores and explains in one pass. Tell it not to edit files.',
      codex: () =>
        "This skill explicitly asks for a sub-agent. Call `spawn_agent` once for a sub-agent that explores and explains in one pass, and collect its answer with `wait_agent`. Never do the exploring yourself in its place: its fresh context is the method, and waiting on it is intended. Tell it not to edit files.",
      "grok-build": () =>
        "Spawn one `Task` subagent with `subagent_type: generalPurpose` that explores and explains in one pass. This `Task` tool has no `readonly` field, so tell it not to edit files.",
    },
  },
  {
    id: "poteto-mode-bundled-skills",
    file: "skills/poteto-mode/SKILL.md",
    find: "Bundled skills live at `../<name>/SKILL.md` from this file, so put this file's absolute path in every `poteto-agent` prompt.",
    replace: {
      "claude-code": (ctx) =>
        `Bundled skills are plugin skills here: run one with the \`Skill\` tool as \`pstack:<name>\`. A \`pstack:poteto-agent\` subagent starts with this skill preloaded. This skill's folder is \`${ctx.skillDir("poteto-mode")}\`.`,
      codex: (ctx) =>
        `Bundled skills live at \`${ctx.root}/skills/<name>/SKILL.md\`. Put this file's absolute path, ${readSkill("poteto-mode")(ctx)}, in every \`poteto-agent\` prompt.`,
      "grok-build": (ctx) =>
        `Bundled skills live at \`${ctx.root}/skills/<name>/SKILL.md\`. Put this file's absolute path, ${readSkill("poteto-mode")(ctx)}, in every \`poteto-agent\` prompt.`,
    },
  },
  {
    id: "no-comments-spawn",
    file: "skills/no-comments/SKILL.md",
    find: 'Spawn `Task` with `subagent_type: "comment-sicko"`.',
    replace: {
      "claude-code": () => 'Spawn the `Agent` tool with `subagent_type: "pstack:comment-sicko"`.',
      codex: (ctx) =>
        `Spawn an agent with \`spawn_agent\` whose \`message\` starts with the line \`Read ${ctx.agentPath("comment-sicko")} and follow it.\`, then collect its report with \`wait_agent\`.`,
    },
  },
  {
    id: "poteto-agent-locate",
    file: "agents/poteto-agent.md",
    find: "Use the absolute path your parent gave you. With no path, before any other work, search `~/.cursor/plugins/` for a file whose path ends in `skills/poteto-mode/SKILL.md`. If more than one file matches, use the copy whose `.cursor-plugin/plugin.json` has the highest `version`. Your skill catalog hides this skill, so a missing catalog entry does not mean pstack is absent. If no such file exists, stop and tell your parent.",
    replace: {
      "claude-code": () =>
        "It is preloaded into your context as the skill `pstack:poteto-mode`. If it is not there, load it with the `Skill` tool as `pstack:poteto-mode` before any other work. If that fails, stop and tell your parent.",
      codex: (ctx) =>
        `It is at ${readSkill("poteto-mode")(ctx)}. Read that path even when your parent gave you another one. If the file does not exist, stop and tell your parent.`,
      "grok-build": (ctx) =>
        `It is at ${readSkill("poteto-mode")(ctx)}. Read that path even when your parent gave you another one. Your skill catalog hides this skill, so a missing catalog entry does not mean pstack is absent. If the file does not exist, stop and tell your parent.`,
    },
  },
  {
    id: "poteto-agent-leaves",
    file: "agents/poteto-agent.md",
    find: "Navigate to a leaf `principle-*` skill whenever you apply that principle.",
    replace: {
      "claude-code": () => "Load a leaf principle with the `Skill` tool as `pstack:principle-<title>` whenever you apply that principle.",
      codex: (ctx) => `Read a leaf principle at \`${ctx.root}/skills/principle-<title>/SKILL.md\` whenever you apply that principle.`,
      "grok-build": (ctx) => `Read a leaf principle at \`${ctx.root}/skills/principle-<title>/SKILL.md\` whenever you apply that principle.`,
    },
  },
];
