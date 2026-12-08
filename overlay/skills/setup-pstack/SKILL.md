---
name: setup-pstack
description: Show or change which model pstack uses per role, for every harness, and re-render the install. Use for /setup-pstack, "configure pstack models", "pstack budget", or changing pstack's model choices.
---

# Setup pstack

This pstack is compiled per harness by pstack-multi-harness, which lives at `{{REPO}}`. Model roles are one config file for all harnesses, not an always-applied rule. Each harness reads a generated copy of its own roles.

- Config, the file you edit: `{{CONFIG}}`
- Generated roles for {{HARNESS}}, never edited by hand: `{{MODELS}}`

## Steps

### 1. Show the current roles

Read `{{CONFIG}}` and `{{MODELS}}`. Show the roles for {{HARNESS}} and the three panel lists as one short table. Say which harnesses are enabled and which orchestrator is set.

### 2. Find what to change

If the user already named the change, use it. Otherwise ask once what to change: a role's model, the budget, a harness's panel seat, or which harnesses are enabled.

A budget moves every role's effort on the ladder `xhigh` > `high` > `medium` > `low`. `large` keeps the efforts in the config, `medium` lowers each one step, and `small` lowers each two steps. No role runs above `xhigh`, and an effort at the bottom stays there. Record the chosen label in `budget`.

### 3. Check each new value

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

### 4. Edit and re-render

Edit `{{CONFIG}}`, then run:

```
{{INSTALL}}
```

It re-renders every enabled harness and registers each one again. If it prints a `FAIL` line, fix what the line names and run it again. Do not edit anything under `dist/`.

### 5. Confirm

Tell the user what changed, in one line per role. Changes reach new sessions only: {{RESTART}}

### 6. Offer a verification skill (optional)

Check whether the project has a way to drive the real app for proof, such as a `verify-*` skill or an existing harness. If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with `/create-verification-skill`." On yes, run that skill. On no, move on.

### 7. Offer a formal verification skill (optional)

Check whether the project already has a skill that runs a model checker, a proof, or another verifier against the code. If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope? I can generate one with `/create-formal-verification-skill`." On yes, run that skill. On no, move on.
