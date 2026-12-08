---
name: setup-pstack
description: "Show or change which model pstack uses per role, for every harness, and re-render the install. Use for /setup-pstack, \"configure pstack models\", \"pstack budget\", or changing pstack's model choices."
---

# Setup pstack

This pstack is compiled per harness by pstack-multi-harness (https://github.com/tarasmychats/pstack-multi-harness). Model roles are not an always-applied rule here. They are one config file for all harnesses, `config/pstack.config.json` in a clone of that repository, and they are compiled into each install. The file Claude Code reads is a generated copy of its own roles:

`${CLAUDE_PLUGIN_ROOT}/pstack-models.md`

Never edit that file by hand.

## Steps

### 1. Show the current roles

Read `${CLAUDE_PLUGIN_ROOT}/pstack-models.md`. Show the roles for Claude Code and the three panel lists as one short table. If the user only asked to see the roles, stop here.

### 2. Find what to change

If the user already named the change, use it. Otherwise ask once what to change: a role's model, the budget, a harness's panel seat, or which harnesses are enabled.

A budget moves every role's effort on the ladder `xhigh` > `high` > `medium` > `low`. `large` keeps the efforts in the config, `medium` lowers each one step, and `small` lowers each two steps. No role runs above `xhigh`, and an effort at the bottom stays there. Record the chosen label in `budget`.

### 3. Find the clone

Run `claude plugin marketplace list --json` and find the entry named `pstack-multi-harness`. When its `source` is `directory`, its `path` is the clone. Otherwise this install came straight from GitHub and there is no clone yet: ask the user where to put one, and run `git clone https://github.com/tarasmychats/pstack-multi-harness` there.

The config is `config/pstack.config.json` in the clone. It also says which harnesses are enabled and which orchestrator is set.

### 4. Check each new value

Never write a model you have not confirmed this account can run.

- With T3 Code, call `orchestrator_capabilities`. It lists every provider's models and effort values.
- Otherwise use the model values your own subagent tool lists. For another harness, ask the user.

Each harness writes a role value its own way, and `roles` uses that form:

| Harness | Role value | Example |
| --- | --- | --- |
| `claude-code` | `<model alias> <effort>` | `opus xhigh` |
| `codex` | `<model> <reasoning effort>` | `gpt-6.2-sol xhigh` |
| `grok-build` | one `Task` model slug | `grok-4.7-xhigh` |

`panelSeat` holds the harness's seat on a review or design panel. `local` is the role value used when that harness is the parent. `model` and `effort` are what another harness passes to T3 Code's `delegate_task`, with the provider and option name from that harness's `t3` block. The panel lists are derived: one seat per enabled harness, and the cross-judge pool lists the other harnesses first, because a judge is never from the parent's vendor.

### 5. Edit and re-render

Edit the config, then run this in the clone:

```
node bin/pstack.mjs install
```

It re-renders every enabled harness and installs each one from the clone. An install that came from GitHub is replaced by the clone's. If it prints a `FAIL` line, fix what the line names and run it again. Never edit anything under `plugins/` or `dist/`: both are generated.

If the user owns the GitHub repository and wants to keep installing from it, tell them what that takes: commit the config and `plugins/`, push, and update the plugin in each harness. Do not commit or push unless they ask.

### 6. Confirm

Tell the user what changed, in one line per role. Changes reach new sessions only: Start a new Claude Code session, or run `/reload-plugins`.

### 7. Offer a verification skill (optional)

Check whether the project has a way to drive the real app for proof, such as a `verify-*` skill or an existing harness. If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with `/pstack:create-verification-skill`." On yes, run that skill. On no, move on.

### 8. Offer a formal verification skill (optional)

Check whether the project already has a skill that runs a model checker, a proof, or another verifier against the code. If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope? I can generate one with `/pstack:create-formal-verification-skill`." On yes, run that skill. On no, move on.
