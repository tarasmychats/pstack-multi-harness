# pstack-multi-harness

[pstack](https://github.com/cursor/plugins/tree/main/pstack) for people who do not work in Cursor: the same skills, compiled for **Claude Code**, **Codex**, and **Grok Build**, with [T3 Code](https://t3.codes) as an optional orchestrator across them.

**This is pstack, not a new thing.** The skills, the principles, and the method are [Lauren Tan](https://github.com/cursor/plugins/tree/main/pstack)'s work. They sit in [`upstream/`](upstream/) as an unmodified copy of [cursor/plugins](https://github.com/cursor/plugins) at one pinned commit ([`upstream/UPSTREAM.json`](upstream/UPSTREAM.json)). What this repository adds is a small compiler that renders that copy into a form each harness can run, plus the fixes listed below. It is a personal project and is not affiliated with Cursor or with the author of pstack. If you use Cursor, install the original.

## Why it exists

pstack is written for Cursor. Its skills name Cursor's tools (`Task`, `readonly: true`, `AskQuestion`), Cursor's model slugs, and Cursor's folders, and 59 of its 60 skills are marked `disable-model-invocation: true`. Outside Cursor that fails in a different way in each harness. ("Grok Build" here is the Cursor agent CLI running Grok and Composer models, the way T3 Code's `cursor` provider drives it.)

| Harness | What happens with upstream pstack |
| --- | --- |
| Claude Code | A slash-only skill is not listed to the model, and the `Skill` tool refuses it and tells the model not to reproduce it another way. Upstream's own Claude Code port keeps every skill slash-only and adds one line, "read the adapter doc first". So `/pstack:teach` reaches `how` and `why` only if the model decides to go and read their files, and in practice it often does not. From a model's own reasoning in real sessions: "the skill mentions `how` and `why` skills, but those aren't available here, so I'll skip them", and "the code is small and effort is limited, so I'll read it directly". |
| Grok Build | Slash-only skills are hidden from the model, and T3 Code hands an invoked skill to the model as bare text with no path. "Run `how`" then names something the model cannot find. The Claude and Gemini model slugs pstack defaults to are not offered. |
| Codex | Skills are plain files, so they are reachable, but every tool name is foreign, and Codex's own rules tell the model not to spawn a subagent unless the user or a skill's instructions "explicitly ask for sub-agents". |

The symptom that started this: `teach` is defined as "run `how`, run `why`, weave the results", and it ran neither.

## What is changed, compared with upstream

Nothing in the skills' method. The changes are all about making the text executable where it runs.

- **One skill can run another.** In Claude Code every skill is model-invocable, so a skill runs another through the `Skill` tool. In Codex and Grok Build every mention of a sibling skill comes with the absolute path of its file.
- **A named skill has to be run.** Each file that names another skill says that doing the skill's work yourself is not running it, and that a small task or a low effort setting is no reason to skip it. Without this, a model at low effort reads "run `how`" as a suggestion.
- **Cursor's vocabulary is translated per harness.** `Task` becomes `Agent` or `spawn_agent`, `readonly: true` becomes "say do not edit files in the brief", `AskQuestion` becomes `AskUserQuestion` or plain text, and so on for about thirty names. Each file gets notes only for the names it uses.
- **Model roles per harness.** One config file says which model plays each pstack role in each harness, in place of Cursor's `pstack-models.mdc`. A panel that wants several vendors gets its other seats through T3 Code.
- **Subagents per harness.** `poteto-agent` and `comment-sicko` are plugin agents in Claude Code, brief files in Codex, and `~/.cursor/agents` entries in Grok Build.
- **"Slash-only" survives in each harness's own terms.** Claude Code: a one-sentence description ending in "On request only." Codex: `agents/openai.yaml` with `allow_implicit_invocation: false`. Grok Build: unchanged.
- **Codex is told it may spawn.** Where a skill asks for a subagent, the notes say so in the words Codex's spawn rules look for.
- **Cursor-only features degrade instead of blocking.** Bugbot, Cursor Automations, and cloud agents do not exist elsewhere. The notes tell the model to write one line naming the skipped step and to go on. `environment: "cloud"` becomes a git worktree.
- **`setup-pstack` is replaced** by one that edits this repository's config. It is the only skill that is not upstream's text ([`overlay/`](overlay/)).
- **Three `cursor-team-kit` skills are bundled** (`deslop`, `control-ui`, `control-cli`), because pstack calls them by name.

## Status

Built for one person's setup and published in case it is useful to someone else.

- Tracks pstack 0.15.51. Verified against Claude Code 2.1.339, Codex CLI 0.174.0, and the Cursor agent CLI 2026.12.04.
- Run for real, headless and inside T3 Code threads, in all three harnesses: `teach` and `how`. `teach` loads `how` and `why` and spawns its subagent in each.
- Everything else is covered by the compiler's checks and by 21 unit tests, not by live runs. The heavier skills (`swarm`, `arena`, `interrogate`, `poteto-mode`) compile clean and have not been exercised end to end.

## Install

You need Node 20 or newer, git, and the CLI of at least one harness: `claude`, `codex`, or the Cursor agent CLI for Grok Build. There are no npm dependencies.

```sh
git clone https://github.com/tarasmychats/pstack-multi-harness
cd pstack-multi-harness
```

Edit [`config/pstack.config.json`](config/pstack.config.json) before the first install:

- Set `"enabled": false` for a harness you do not have.
- Set `"orchestrator": "none"` if you do not use T3 Code. Panels then stay inside one harness.
- Put in model names your account can run.

```sh
node bin/pstack.mjs install     # build dist/<harness>, then register each tree with its harness
node bin/pstack.mjs doctor      # built? current? installed? what else answers to pstack's names?
```

Start a new session in each harness, then:

| Harness | Run a skill | Where it is installed |
| --- | --- | --- |
| Claude Code | `/pstack:teach …` | plugin `pstack@pstack-multi-harness`, user scope |
| Codex | `$pstack:teach …` | plugin `pstack@pstack-multi-harness` |
| Grok Build | `/teach …` | one symlink per skill in `~/.cursor/skills`, subagents in `~/.cursor/agents` |

Things to know:

- **Keep the clone where it is.** The rendered text contains absolute paths into `dist/`, because two of the three harnesses can hand the model a skill's text with no location attached. That is also why `dist/` is not committed and this repository cannot be added as a marketplace straight from GitHub. If you move the clone, run `install` again.
- **`install` only adds its own entries.** It never removes another pstack install and never replaces a file in `~/.cursor/skills` it did not create. `doctor` lists anything else that answers to pstack's names, with the command that removes it. Two installs side by side under the same names will confuse the model, so remove the other one.
- **Claude Code lists all 63 skills to the model** in every session, which upstream's slash-only skills are not. Their descriptions are cut to one sentence to keep that near 2,000 tokens.
- **Undo:** `node bin/pstack.mjs uninstall`.

## Models

[`config/pstack.config.json`](config/pstack.config.json) says which model plays each pstack role in each harness. The build turns it into `dist/<harness>/pstack-models.md`, which skills read where upstream reads `pstack-models.mdc`.

A subagent can only run its own harness's models: Claude models in Claude Code, GPT models in Codex, Grok and Composer in Grok Build. A panel that wants several vendors (`arena`, `interrogate`, `swarm` judges) gets one local seat plus one seat per other enabled harness, and the remote seats are run through T3 Code's `delegate_task`. With `"orchestrator": "none"` every seat is local.

After a change, run `install` again. Inside a harness, the `setup-pstack` skill walks through the same edit.

## How it works

```
upstream/        pristine copy of pstack, pinned to one commit. Never edited.
overlay/         skills that replace an upstream skill of the same name (setup-pstack)
src/lexicon.mjs  the Cursor vocabulary: every name that means something only in Cursor
harnesses/       one module per harness: what each name becomes there, and how to install
orchestrators/   what T3 Code adds on top of any harness (delegate_task, PRs, schedules)
patches.mjs      sentences rewritten outright, anchored to exact upstream text
config/          which harnesses are on, and which model plays which role in each
dist/<harness>/  the rendered trees (generated, not committed)
```

Upstream's Claude Code port asks the model to translate at run time: read an adapter document, then apply it to the skill. This compiles instead, so each skill already speaks the harness's language when the model reads it. For every markdown file the compiler does four things.

1. **Notes.** It finds which Cursor names this one file uses and writes a short block under the title with one row per name, in this harness's terms, plus how to run the other pstack skills the file mentions. A file that uses no Cursor name and names no other skill gets no block.
2. **Patches.** A few sentences on hot paths are replaced outright, such as the one in `how` that spawns its subagent.
3. **Frontmatter.** Each harness gets its own form of "slash-only".
4. **Links and commands.** `/teach` becomes `/pstack:teach` or `$pstack:teach`, and a relative link that would leave the tree points at the pinned upstream commit.

The build fails closed. A Cursor name no harness has mapped, a patch whose upstream sentence changed, a mention of Cursor that nothing explains, and a link that resolves nowhere each stop the build with the file and the line. So an upstream update cannot quietly ship Cursor wording.

## Checking that skills really load

```sh
node --test test/*.test.mjs          # compiler, install, and observer tests. Free.
node bin/pstack.mjs check            # render every harness in memory and report problems. Free.
node bin/pstack.mjs e2e --repo ~/code/some-repo
node bin/pstack.mjs e2e --repo ~/code/some-repo --harness codex --scenario how --question "how does checkout work?"
```

`e2e` runs real agents and spends real tokens. It clones the repository into `e2e/.runs/`, runs a skill headless in each harness against the clone, and reads the harness's own event stream and session files. A scenario passes only when the skills it names were loaded: an accepted `Skill` call in Claude Code, a read of the skill's file from the tree in Codex and Grok Build. An answer that reads well without loading them fails. `--tree <path>` points a harness at another tree, such as upstream's, for a baseline. `--replay <log>` judges a saved log again without running anything.

A headless run is not the whole check. T3 Code adds its own instructions and often runs a thread at low effort, and a model that follows a skill in a plain CLI run can cut corners there. After a change to the notes, also run the skill in a T3 Code thread per provider and read what it loaded: `~/.claude/projects/<slug>/<session>.jsonl` for Claude Code, `~/.codex/sessions` and `~/.codex/archived_sessions` for Codex, the thread's activity for Grok Build.

## Updating pstack

```sh
node bin/pstack.mjs update-upstream          # or a tag or a commit
git diff upstream/
node bin/pstack.mjs install
```

`update-upstream` replaces `upstream/` and then builds in memory. If upstream added a Cursor name or rewrote a patched sentence, it prints each one. Fix them in `src/lexicon.mjs`, `patches.mjs`, or the harness modules.

## Adding a harness

1. Copy the closest module in [`harnesses/`](harnesses/) and rename it. `codex.mjs` is the model for a harness where a skill is a file, `claude-code.mjs` for one with a skill tool.
2. Fill in its `dialect`: one entry per id in `src/lexicon.mjs`. Write what the model should do in that harness, or `null` when the name is native there. The build fails until every id has an entry.
3. Add it to `harnesses/index.mjs` and to `config/pstack.config.json`, with its model roles.
4. Add its sentence to any patch in `patches.mjs` where the notes are not enough. A harness with no entry keeps the upstream sentence and its notes.
5. Run `node bin/pstack.mjs e2e --repo <repo> --harness <id>`, read the log, and tighten the notes until the scenario passes.

What a harness module provides:

| Field | Purpose |
| --- | --- |
| `id`, `title` | folder name under `dist/`, and the name used in notes |
| `userCommand(name)` | how a person types a skill: `/pstack:x`, `$pstack:x`, `/x` |
| `runSkill(shown, refs, ctx)` | the note that tells the model how one skill runs another |
| `frontmatter(fields, skill, ctx)` | the skill's frontmatter in this harness's form |
| `dialect` | what each Cursor name becomes |
| `modelNotes()` | how to read a line of the roles file |
| `agentFiles(agent, ctx)` | subagent definitions in this harness's form |
| `rootFiles(ctx)`, `skillExtras(skill, ctx)`, `repoFiles(dist)` | plugin manifests and other generated files |
| `placeholders(ctx)` | values for `{{KEY}}` in overlay skills |
| `invariants(files)` | checks on the rendered tree that only this harness needs |
| `install.apply / remove / status` | registering the tree, and reporting on it |
| `e2e.invoke / observe` | running a skill headless, and reading which skills it loaded |

A new orchestrator is one module in [`orchestrators/`](orchestrators/) with the notes it adds, and its name in the config.

## Credits and license

- **pstack** is by Lauren Tan, MIT. Source: [cursor/plugins/pstack](https://github.com/cursor/plugins/tree/main/pstack). License: [`upstream/pstack/LICENSE`](upstream/pstack/LICENSE).
- **cursor-team-kit** skills are by Cursor, MIT. Source: [cursor/plugins/cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit). License: [`upstream/cursor-team-kit/LICENSE`](upstream/cursor-team-kit/LICENSE).
- The compiler, everything outside `upstream/`, is MIT. See [`LICENSE`](LICENSE).

Bugs in how a skill behaves in Claude Code, Codex, or Grok Build belong here. Anything about what a skill says belongs upstream.
