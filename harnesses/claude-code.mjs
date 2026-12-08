import { events, skillsInText } from "../e2e/run.mjs";
import { cliJson, must } from "../src/install.mjs";
import { field, setField } from "../src/util.mjs";
import { MUST_RUN, SOURCE, basePlaceholders, common, isSlashOnly, pluginManifest, withoutCursorKeys } from "./shared.mjs";

const TITLE = "Claude Code";
const MARKETPLACE = "pstack-multi-harness";
const PLUGIN = `pstack@${MARKETPLACE}`;

const GATE = "On request only.";
const UPDATE = `For an install from GitHub, push and then run: claude plugin marketplace update ${MARKETPLACE} && claude plugin update ${PLUGIN}. To use this clone's tree, run: node bin/pstack.mjs install`;

/** The first sentence, cut at a word when it runs long. */
function gist(description, limit = 100) {
  const first = description.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? description;
  if (first.length <= limit) return first;
  const cut = first.slice(0, limit).replace(/\s+\S*$/, "");
  return `${cut.replace(/(\s+(and|or|to|of|the|a|for)|[\s,;:(\/-])+$/, "")}.`;
}

const installed = () => (cliJson("claude", ["plugin", "list", "--json"]) ?? []).filter((plugin) => /^pstack@/.test(plugin.id));

/**
 * Claude Code, verified against CLI 2.1.339.
 *
 * The fact this backend is built around: the `Skill` tool refuses a skill marked
 * `disable-model-invocation: true` and tells the model not to reproduce it another way. Upstream
 * marks 59 of 60 skills that way, so in Claude Code no pstack skill could run another one. Here
 * every skill is model-invocable and one skill runs another through the `Skill` tool, which is the
 * mechanism the harness provides for exactly that.
 */
export default {
  id: "claude-code",
  title: TITLE,

  userCommand: (name) => `/pstack:${name}`,

  /**
   * Claude Code puts the plugin's folder in place of this variable when it loads a skill or a
   * subagent. A file the model opens by itself, such as a playbook, gets no such help, so it names
   * a path relative to its own folder.
   */
  anchor: (file) => (/^(skills\/[^/]+\/SKILL|agents\/[^/]+)\.md$/.test(file) ? "${CLAUDE_PLUGIN_ROOT}" : null),

  runSkill: (shown, refs) =>
    `**Other pstack skills** named below (${shown}) are plugin skills. Run one by calling the \`Skill\` tool with \`pstack:<name>\`, for example \`pstack:${refs[0]}\`. The call returns that skill's instructions. Follow them in full, and never answer from what you assume a skill says. ${MUST_RUN} A subagent runs a skill the same way, so name the skill in its brief.`,

  /**
   * Slash-only upstream becomes model-invocable here, with the "on request only" rule moved into
   * the description, the one place Claude Code reads when it decides whether to load a skill.
   *
   * A model-invocable skill is listed in every session, which a slash-only one is not. So its
   * description shrinks to its first sentence: the trigger phrases upstream wrote are for a model
   * choosing a skill by itself, and these skills are never chosen that way.
   */
  frontmatter(fields, skill) {
    let next = withoutCursorKeys(fields);
    if (isSlashOnly(fields)) {
      next = setField(next, "disable-model-invocation");
      next = next.map(([key, value]) => (key === "description" ? [key, `${gist(String(value))} ${GATE}`] : [key, value]));
    }
    return next;
  },

  dialect: {
    task: "the `Agent` tool.",
    subagents: null,
    generalPurpose: '`subagent_type: "general-purpose"`.',
    potetoAgent: '`subagent_type: "pstack:poteto-agent"`. Pass `model` and `effort` on every call that spawns it, from the role\'s line in the roles file.',
    commentSicko: '`subagent_type: "pstack:comment-sicko"`.',
    readonly:
      '`Agent` has no `readonly` field. For work that needs judgment, use `subagent_type: "general-purpose"`, say "do not edit files" in the brief, and check `git status` afterward. For a quick lookup, `subagent_type: "Explore"` is read-only.',
    environment:
      '`Agent` has no `environment` field. In place of `environment: "cloud"`, pass `isolation: "worktree"` and name the branch or commit the worker checks out. Omit `environment: "local"`. In place of `cloud_base_branch: <b>`, tell the worker to check out `<b>` first.',
    background: "omit it. `Agent` runs in the background by default and you are notified when it finishes.",
    resume: "continue a subagent with `SendMessage` to its id when that tool is listed. Otherwise spawn a fresh agent and paste the earlier result into its brief.",
    fileAttachments: common(TITLE).fileAttachments,
    askQuestion: "`AskUserQuestion`. When it is not in your tools, ask in plain text.",
    todolist: "use `TodoWrite` or the task tools when your session lists them. Otherwise keep the list in your reply and update it at each phase.",
    modelSlugs: (ctx) =>
      `the Cursor slugs and defaults named below do not exist here. Read the role's line in \`${ctx.modelsPath}\` once per session and use it. \`Agent\` takes \`model\` (\`opus\`, \`sonnet\`, \`haiku\`, \`fable\`) and \`effort\` as two fields, so \`opus xhigh\` is \`model: "opus"\`, \`effort: "xhigh"\`. For \`auto\`, \`inherit\`, or \`inherit-parent\`, omit \`model\`.`,
    modelsRule: (ctx) => `\`${ctx.modelsPath}\`. Read it; it is not preloaded. \`/pstack:setup-pstack\` explains how to change it.`,
    cursorSkillsPath: "`.claude/skills/` in a project, `~/.claude/skills/` for the user.",
    cursorPluginsPath: (ctx) => `pstack is installed at \`${ctx.root}\`.`,
    cursorRules: "`CLAUDE.md`, or `AGENTS.md` when `CLAUDE.md` only imports it. Claude Code does not read `.mdc` files.",
    transcripts:
      "`~/.claude/projects/<slug>/<session>.jsonl`, where `<slug>` is the workspace path with each `/` and `.` changed to `-`. The newest `.jsonl` there is this session, and `<session>/subagents/` holds subagent transcripts. Read only this workspace's folder.",
    bugbot: common(TITLE).bugbot,
    automations: common(TITLE).automations,
    cloudAgent: 'an `Agent` call with `isolation: "worktree"`. Name the branch or commit the worker checks out.',
    prTool: common(TITLE).prTool,
    cursorProject: "there are no Cursor Projects here. This thread is the coordinator and its workers are subagents.",
    loop: "run the loop yourself: repeat the check in this turn until it passes or the stop rule fires.",
    watchPr: null,
    imageGen: "use an image-generation tool if your session lists one. Otherwise draw with Mermaid, and say that the image step fell back.",
    teamKit: "`deslop`, `control-ui`, and `control-cli` are bundled in this plugin. Run them like any other pstack skill, as `pstack:deslop`, `pstack:control-ui`, and `pstack:control-cli`.",
    visualize: "there is no `/visualize` here. Use a charting skill if your session lists one, otherwise Mermaid.",
    createSkill: "use the `skill-creator` skill if your session lists it. Otherwise write the `SKILL.md` by hand.",
  },

  modelNotes: () => [
    '- `opus xhigh` means: on the `Agent` call pass `model: "opus"` and `effort: "xhigh"`. `model` takes `opus`, `sonnet`, `haiku`, or `fable`.',
    "- `inherit` means: omit `model`, so the subagent runs on this thread's model.",
    "- If `Agent` rejects a value, omit `model` and say so.",
    "- Fable runs outside a panel only when the user named it for this task, as the Subagents section of poteto-mode says.",
  ],

  agentFiles({ name, fields, body }, ctx) {
    const lines = [`name: ${name}`, `description: ${JSON.stringify(field(fields, "description") ?? name)}`];
    if (field(fields, "model")) {
      const [model, effort] = ctx.config.harnesses["claude-code"].roles["feature, refactoring"].split(" ");
      lines.push(`model: ${model}`, `effort: ${effort}`);
    }
    if (name === "poteto-agent") lines.push("skills:", "  - pstack:poteto-mode");
    return [{ path: `agents/${name}.md`, text: `---\n${lines.join("\n")}\n---\n\n${body.replace(/^\n+/, "")}` }];
  },

  rootFiles: (ctx) => [{ path: ".claude-plugin/plugin.json", text: `${JSON.stringify(pluginManifest(ctx), null, 2)}\n` }],

  placeholders: (ctx) => ({
    ...basePlaceholders(ctx),
    RESTART: "Start a new Claude Code session, or run `/reload-plugins`.",
    CLONE: `Run \`claude plugin marketplace list --json\` and find the entry named \`${MARKETPLACE}\`. When its \`source\` is \`directory\`, its \`path\` is the clone. Otherwise this install came straight from GitHub and there is no clone yet: ask the user where to put one, and run \`git clone ${SOURCE}\` there.`,
  }),

  /** What must hold in the rendered tree, beyond the checks every harness shares. */
  invariants(files) {
    const problems = [];
    for (const [path, file] of files) {
      if (!path.endsWith("/SKILL.md")) continue;
      if (/^disable-model-invocation:\s*true/m.test(file.bytes.toString("utf8").split("\n---\n")[0])) {
        problems.push(`${path}: still slash-only, so the Skill tool would refuse it`);
      }
    }
    return problems;
  },

  e2e: {
    /** `--plugin-dir` loads the rendered tree for this run only, so the test needs no install. */
    invoke: ({ tree, skill, question }) => ({
      cmd: "claude",
      args: ["-p", `/pstack:${skill} ${question}`, "--plugin-dir", tree, "--output-format", "stream-json", "--verbose"],
    }),
    /**
     * A loaded skill is a `Skill` call the harness accepted, or a read of its SKILL.md from the
     * tree, which is how upstream's own Claude Code port reaches a skill. A refused `Skill` call
     * loads nothing and is reported.
     */
    observe(stdout, tree) {
      const asked = new Map();
      const loaded = new Set();
      const refused = new Set();
      const spawned = new Set();
      let answer = "";
      for (const event of events(stdout)) {
        if (event.type === "result") answer = event.result ?? "";
        const content = Array.isArray(event.message?.content) ? event.message.content : [];
        for (const block of content) {
          if (block.type === "tool_result" && asked.has(block.tool_use_id)) {
            const name = asked.get(block.tool_use_id);
            if (/cannot be used with Skill tool|Unknown skill/.test(JSON.stringify(block.content ?? ""))) refused.add(name);
            else loaded.add(name);
          }
          if (block.type !== "tool_use") continue;
          const input = JSON.stringify(block.input ?? {});
          if (block.name === "Skill") asked.set(block.id, String(block.input?.skill ?? "").replace(/^pstack:/, ""));
          if (block.name === "Agent" || block.name === "Task") spawned.add(block.id);
          if ((block.name === "Bash" || block.name === "Read") && input.includes(tree)) for (const name of skillsInText(input)) loaded.add(name);
        }
      }
      return { loaded, subagents: spawned.size, answer, refused: [...refused] };
    },
  },

  /**
   * A user-scope plugin from a marketplace that is this clone. Claude Code keeps its own copy of
   * the tree, so every install refreshes it. A marketplace of the same name that was added from
   * GitHub is replaced: it would keep serving the published tree, not the one built here.
   */
  install: {
    apply({ repo }) {
      const market = (cliJson("claude", ["plugin", "marketplace", "list", "--json"]) ?? []).find((entry) => entry.name === MARKETPLACE);
      const local = market?.source === "directory" && market.path === repo;
      if (market && !local) must("claude", ["plugin", "marketplace", "remove", MARKETPLACE]);
      if (local) must("claude", ["plugin", "marketplace", "update", MARKETPLACE]);
      else must("claude", ["plugin", "marketplace", "add", repo]);
      if (installed().some((plugin) => plugin.id === PLUGIN && plugin.scope === "user")) must("claude", ["plugin", "uninstall", PLUGIN, "--scope", "user"]);
      must("claude", ["plugin", "install", PLUGIN, "--scope", "user"]);
      return [`plugin ${PLUGIN} at user scope. Skills run as /pstack:<name>.`];
    },
    remove() {
      const lines = [];
      if (installed().some((plugin) => plugin.id === PLUGIN && plugin.scope === "user")) {
        must("claude", ["plugin", "uninstall", PLUGIN, "--scope", "user"]);
        lines.push(`removed plugin ${PLUGIN}`);
      }
      if ((cliJson("claude", ["plugin", "marketplace", "list", "--json"]) ?? []).some((market) => market.name === MARKETPLACE)) {
        must("claude", ["plugin", "marketplace", "remove", MARKETPLACE]);
        lines.push(`removed marketplace ${MARKETPLACE}`);
      }
      return lines;
    },
    status({ version }) {
      const plugins = installed();
      const mine = plugins.find((plugin) => plugin.id === PLUGIN);
      const others = plugins.filter((plugin) => plugin.id !== PLUGIN);
      return {
        installed: Boolean(mine),
        detail: mine ? `${PLUGIN} ${mine.version}, ${mine.scope} scope` : "not installed",
        warnings: [
          ...(mine && mine.version !== version ? [`installed is ${mine.version}, and this clone builds ${version}. ${UPDATE}`] : []),
          ...others.map(
            (plugin) =>
              `${plugin.id} is installed too (${plugin.scope} scope${plugin.projectPath ? `, ${plugin.projectPath}` : ""}). Two plugins named pstack answer to /pstack:<name> there. Remove the other one: ${plugin.projectPath ? `cd ${plugin.projectPath} && ` : ""}claude plugin uninstall ${plugin.id} --scope ${plugin.scope}`,
          ),
        ],
      };
    },
  },

  marketplace: MARKETPLACE,
  /** The marketplace file lives at the repo root and points at the rendered tree. */
  repoFiles: (tree) => [
    {
      path: ".claude-plugin/marketplace.json",
      text: `${JSON.stringify(
        { name: MARKETPLACE, owner: { name: "pstack-multi-harness" }, metadata: { description: "pstack by Lauren Tan, compiled for Claude Code. Source: " + SOURCE }, plugins: [{ name: "pstack", source: `./${tree}`, description: "pstack by Lauren Tan, compiled for Claude Code" }] },
        null,
        2,
      )}\n`,
    },
  ],
};
