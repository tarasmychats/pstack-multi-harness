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

- **One skill can run another.** In Claude Code every skill is model-invocable, so a skill runs another through the `Skill` tool. In Codex and Grok Build every mention of a sibling skill comes with the path of its file: relative to the file that names it in Codex, absolute in Grok Build.
- **A named skill has to be run.** Each file that names another skill says that doing the skill's work yourself is not running it, and that a small task or a low effort setting is no reason to skip it. Without this, a model at low effort reads "run `how`" as a suggestion.
- **Cursor's vocabulary is translated per harness.** `Task` becomes `Agent` or `spawn_agent`, `readonly: true` becomes "say do not edit files in the brief", `AskQuestion` becomes `AskUserQuestion` or plain text, and so on for about thirty names. Each file gets notes only for the names it uses.
- **Model roles per harness.** One config file says which model plays each pstack role in each harness, in place of Cursor's `pstack-models.mdc`. A panel that wants several vendors gets its other seats through T3 Code.
- **Subagents per harness.** `poteto-agent` and `comment-sicko` are plugin agents in Claude Code, brief files in Codex, and `~/.cursor/agents` entries in Grok Build.
- **"Slash-only" survives in each harness's own terms.** Claude Code: a one-sentence description ending in "On request only." Codex: `agents/openai.yaml` with `allow_implicit_invocation: false`. Grok Build: unchanged.
- **Codex is told it may spawn.** Where a skill asks for a subagent, the notes say so in the words Codex's spawn rules look for.
- **Cursor-only features degrade instead of blocking.** Bugbot, Cursor Automations, and cloud agents do not exist elsewhere. The notes tell the model to write one line naming the skipped step and to go on. `environment: "cloud"` becomes a git worktree.
- **`setup-pstack` is replaced** by one that shows the roles and edits this repository's config in a clone. It is the only skill that is not upstream's text ([`overlay/`](overlay/)).
- **Three `cursor-team-kit` skills are bundled** (`deslop`, `control-ui`, `control-cli`), because pstack calls them by name.

## Status

Built for one person's setup and published in case it is useful to someone else.

- Tracks pstack 0.15.51. Verified against Claude Code 2.1.339, Codex CLI 0.174.0, and the Cursor agent CLI 2026.12.04.
- Run for real, headless and inside T3 Code threads, in all three harnesses: `teach` and `how`. `teach` loads `how` and `why` and spawns its subagent in each.
- Everything else is covered by the compiler's checks and by 25 unit tests, not by live runs. The heavier skills (`swarm`, `arena`, `interrogate`, `poteto-mode`) compile clean and have not been exercised end to end.

## Install

### Claude Code and Codex: a plugin from GitHub

No clone and no Node. This repository is a plugin marketplace for both.

```sh
# Claude Code 2.1.275 or newer
claude plugin install pstack --marketplace tarasmychats/pstack-multi-harness

# Codex
codex plugin marketplace add tarasmychats/pstack-multi-harness
codex plugin add pstack@pstack-multi-harness
```

Inside a Claude Code session the same install is:

```
/plugin install pstack --marketplace tarasmychats/pstack-multi-harness
```

Start a new session, then run a skill: `/pstack:teach …` in Claude Code, `$pstack:teach …` in Codex.

To pick up a new commit later:

```sh
claude plugin marketplace update pstack-multi-harness && claude plugin update pstack@pstack-multi-harness
codex plugin marketplace upgrade
```

What you get is the tree in [`plugins/`](plugins/), built from this repository's [config](config/pstack.config.json): its model roles, and T3 Code as the orchestrator. Without T3 Code the skills still run, and a panel that wants several vendors runs on one. For your own models, install from a clone.

### Grok Build, or your own models: from a clone

Grok Build has no marketplace this can be served from. T3 Code's skill picker reads `~/.cursor/skills` only, and it hands an invoked skill to the model as bare text, so each skill has to be linked there and has to name the others by absolute path. That tree is built on your machine.

You need Node 20 or newer and git. There are no npm dependencies.

```sh
git clone https://github.com/tarasmychats/pstack-multi-harness
cd pstack-multi-harness
node bin/pstack.mjs install --harness grok-build   # Grok Build only
node bin/pstack.mjs doctor                         # built? current? installed? what else answers to pstack's names?
```

Then `/teach …` in a new Grok Build thread. The skills are one symlink each in `~/.cursor/skills`, and the subagents are in `~/.cursor/agents`.

For your own models in any harness, edit [`config/pstack.config.json`](config/pstack.config.json) in the clone first:

- Set `"enabled": false` for a harness you do not have.
- Set `"orchestrator": "none"` if you do not use T3 Code. Panels then stay inside one harness.
- Put in model names your account can run.

```sh
node bin/pstack.mjs install     # build every enabled harness, then install each one from this clone
```

For Claude Code and Codex this registers the clone as the marketplace `pstack-multi-harness`, in place of the one from GitHub.

### Things to know

- **Keep a clone where it is** while Grok Build uses it. `dist/grok-build` contains absolute paths, so after moving the clone, run `install` again. The Claude Code and Codex trees have no such paths.
- **`install` only adds its own entries.** It never removes another pstack install and never replaces a file in `~/.cursor/skills` it did not create. `doctor` lists anything else that answers to pstack's names, with the command that removes it. Two installs side by side under the same names will confuse the model, so remove the other one.
- **Claude Code lists all 63 skills to the model** in every session, which upstream's slash-only skills are not. Their descriptions are cut to one sentence to keep that near 2,000 tokens.
- **Undo:** `node bin/pstack.mjs uninstall` for an install from a clone. For a plugin from GitHub, `claude plugin uninstall pstack@pstack-multi-harness` and `codex plugin remove pstack@pstack-multi-harness`.

## Models

[`config/pstack.config.json`](config/pstack.config.json) says which model plays each pstack role in each harness. The build turns it into a `pstack-models.md` in each tree, which skills read where upstream reads `pstack-models.mdc`.

A subagent can only run its own harness's models: Claude models in Claude Code, GPT models in Codex, Grok and Composer in Grok Build. A panel that wants several vendors (`arena`, `interrogate`, `swarm` judges) gets one local seat plus one seat per other enabled harness, and the remote seats are run through T3 Code's `delegate_task`. A remote seat is a thread in that other harness, so a skill it is told to run has to be installed there too: for a panel across three harnesses, install pstack in all three. With `"orchestrator": "none"` every seat is local.

The roles are compiled into the install, so a change means a new build: edit the config in a clone and run `install`. Inside a harness, the `setup-pstack` skill shows the roles and walks through the same edit.

## How it works

```
upstream/        copy of pstack, pinned to one commit, without the tests of the statechart scripts. Never edited.
overlay/         skills that replace an upstream skill of the same name (setup-pstack)
src/lexicon.mjs  the Cursor vocabulary: every name that means something only in Cursor
harnesses/       one module per harness: what each name becomes there, and how to install
orchestrators/   what T3 Code adds on top of any harness (delegate_task, PRs, schedules)
patches.mjs      sentences rewritten outright, anchored to exact upstream text
config/          which harnesses are on, and which model plays which role in each
plugins/<id>/    rendered trees for Claude Code and Codex. Generated and committed: a marketplace serves them.
dist/<id>/       rendered tree for Grok Build. Generated per machine, not committed.
```

Upstream's Claude Code port asks the model to translate at run time: read an adapter document, then apply it to the skill. This compiles instead, so each skill already speaks the harness's language when the model reads it. For every markdown file the compiler does four things.

1. **Notes.** It finds which Cursor names this one file uses and writes a short block under the title with one row per name, in this harness's terms, plus how to run the other pstack skills the file mentions. A file that uses no Cursor name and names no other skill gets no block.
2. **Patches.** A few sentences on hot paths are replaced outright, such as the one in `how` that spawns its subagent.
3. **Frontmatter.** Each harness gets its own form of "slash-only".
4. **Links and commands.** `/teach` becomes `/pstack:teach` or `$pstack:teach`, and a relative link that would leave the tree points at the pinned upstream commit.

The build fails closed. A Cursor name no harness has mapped, a patch whose upstream sentence changed, a mention of Cursor that nothing explains, and a link that resolves nowhere each stop the build with the file and the line. So an upstream update cannot quietly ship Cursor wording.

### Portable trees

A marketplace serves what the repository holds, so a tree it serves cannot name a folder of the machine that built it. Each harness says how a file names another path in its tree:

- **Claude Code** fills in `${CLAUDE_PLUGIN_ROOT}` when it loads a skill or a subagent, so those files use it. A file the model opens by itself, such as a playbook, gets no such help and names a path relative to its own folder.
- **Codex** puts nothing into a skill's text, so every path is relative to the file that names it. The model knows that file's folder: Codex gives it the path of a skill the user names, and it reads every other file by path.
- **Grok Build** gets absolute paths, for the reason given under Install. Its tree is the one that is not portable.

The build fails if a portable tree names the repository's folder or the home folder. A plugin's version is pstack's version plus a hash of the tree, such as `0.15.51+ff54b183`. Claude Code serves an installed plugin from its cache until that string changes, so a version that stayed the same across a commit would leave every install on the old text.

After any change to the sources or the config, run `node bin/pstack.mjs build` and commit `plugins/` with it. CI fails when the committed trees are not what the sources render to.

## Checking that skills really load

```sh
node --test test/*.test.mjs          # compiler, install, and observer tests. Free.
node bin/pstack.mjs check            # render every harness in memory and report problems. Free.
node bin/pstack.mjs check --plugins  # the same, and the committed trees in plugins/ are current. Free.
node bin/pstack.mjs e2e --repo ~/code/some-repo
node bin/pstack.mjs e2e --repo ~/code/some-repo --harness codex --scenario how --question "how does checkout work?"
```

`e2e` runs real agents and spends real tokens. It clones the repository into `e2e/.runs/`, runs a skill headless in each harness against the clone, and reads the harness's own event stream and session files. A scenario passes only when the skills it names were loaded: an accepted `Skill` call in Claude Code, a read of the skill's file in Codex and Grok Build. An answer that reads well without loading them fails. `--tree <path>` points a harness at another tree, such as upstream's, for a baseline. `--replay <log>` judges a saved log again without running anything.

A headless run is not the whole check. T3 Code adds its own instructions and often runs a thread at low effort, and a model that follows a skill in a plain CLI run can cut corners there. One of those instructions tells a delegated child to start no subagents unless its task says to. A child given only `$pstack:teach …` then reads `how` and does the digging itself, so a task that should exercise subagents has to say they are allowed. The roles file tells a skill to add that sentence when it hands a seat to another harness. After a change to the notes, also run the skill in a T3 Code thread per provider and read what it loaded: `~/.claude/projects/<slug>/<session>.jsonl` for Claude Code, `~/.codex/sessions` and `~/.codex/archived_sessions` for Codex, the thread's activity for Grok Build.

## Updating pstack

```sh
node bin/pstack.mjs update-upstream          # or a tag or a commit
git diff upstream/
node bin/pstack.mjs build                    # then commit upstream/ and plugins/ together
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
| `id`, `title` | the tree's folder name, and the name used in notes |
| `anchor(file)` | optional. How a file names a path in the tree: a prefix the harness fills in when it loads that file, or `null` for "relative to this file". A harness with an `anchor` is portable, so its tree goes to `plugins/<id>` and is committed. Without one the tree gets absolute paths and goes to `dist/<id>` |
| `userCommand(name)` | how a person types a skill: `/pstack:x`, `$pstack:x`, `/x` |
| `runSkill(shown, refs, ctx)` | the note that tells the model how one skill runs another |
| `frontmatter(fields, skill, ctx)` | the skill's frontmatter in this harness's form |
| `dialect` | what each Cursor name becomes |
| `modelNotes()` | how to read a line of the roles file |
| `agentFiles(agent, ctx)` | subagent definitions in this harness's form |
| `rootFiles(ctx)`, `skillExtras(skill, ctx)`, `repoFiles(tree)` | plugin manifests and other generated files |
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
