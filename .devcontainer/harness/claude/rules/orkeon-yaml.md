---
paths:
  - "teams/*/crew/**/*.yaml"
  - "teams/*/crew/**/*.yml"
  - "library/agents/**/*.yaml"
  - "library/examples/teams/*/crew/**/*.yaml"
---

# Orkeon crew in YAML

Source of truth: `references/orkeon/yaml-schema.md` (exact keys), `references/orkeon/orkeon-reference.md`
(modes, tool catalogue, pitfalls § 9), `references/orkeon/studio-layout.md` (folder shape). Orkeon
1.2.0. This rule only states what to hold while editing; it never replaces those files.
Designing the team: `references/design/team-patterns.md` (its shape), `tools-selection.md` (where each
piece of work goes), `io-contracts.md` (what it reads, writes and keeps), `prompting.md` (agents and
tasks), `sizing-and-cost.md` (limits, budgets). Holding up: `references/reliability/error-handling.md`,
`resume-patterns.md`, `incremental-patterns.md`, `security.md`; what Orkeon itself gives for resume and
memory: `references/orkeon/resume-and-memory.md`; its models and settings: `references/orkeon/llm-profiles.md`.

## Shape

- `crew/config.yaml` + `crew/agents/<id>.yaml` + `crew/tasks/<id>.yaml`. **The file name is the id**
  (snake_case or kebab-case, ASCII); `agent:`, `dependencies:` and `managerAgent:` refer to it.
- Keys at the root of each file: no `crew:` wrapper, no `agents:` / `tasks:` key in `config.yaml`,
  no `mounts:` block (it resolves entries the team does not have — mounts live in `mounts.json`).
- Nothing but the definition under `crew/` — no `crew/crew/` either (`orkeon run crew` would load it in
  place of the team's) —, never a `*.ork.ts` beside the YAML (`orkeon run` refuses an ambiguous folder,
  Studio finds no crew) nor at the team root (set aside, it never runs). An `agents/` or `tasks/` folder
  at the team root is only the folder of a mount point: Studio and `orkeon run` read `crew/` first.

## Keys

- **camelCase** keys (the loader also accepts snake_case, case-sensitively; keep one style per team). An
  unknown, retired or duplicate key, or a `<<:` merge key, fails the load with its file and line since
  Orkeon `main` at acd59d6 (`maxIter`, not `maxIterations` nor `MaxIter`); agents and tasks may be `.yaml`
  or `.yml` files, never both for one id.
- Required: crew `name` + `goal`; agent `goal`; task `description` + `expectedOutput`.
- `allowDelegation: false` on every agent, unless the mode is `hierarchical` / `autonomous` or the
  design asks for delegation (the YAML default is `true`).
- **No `model`**, no provider, no key: the LLM comes from the team's settings file
  `settings/<slug>/appsettings.json`, which the launchers pass, else from the machine's settings —
  `ORKEON_Llm__*` variables override both; in Studio, from the same team settings file for a team right
  under its teams root, else from Studio's settings, under the model setting the card names (D33). Model
  settings (`temperature`, `maxTokens`, `thinking`, `responseFormat`) go on the
  agent or the crew, `llm:`, or on a task, `llmOverride:` — all applied on Orkeon `main` at 151a762;
  `thinking.effort` takes `low|medium|high|xhigh|max`, a provider sending the highest level its field
  knows below the one asked, with a warning (#242).
  `maxRpm`, on an agent or the crew, is applied too — the request of too many waits —: none unless the
  design asks for one; 0 or less fails the load, like a `maxIter` — and, since 13461ea, a `maxTokens` — of 0 or less
  (`references/orkeon/yaml-schema.md`). `maxExecutionTime` (agent, whole seconds) fails a task that runs past
  it: none unless the design caps a stuck task, never on a `hierarchical` manager. A named profile,
  `llm: { profile: <id> }`, only with a decision (`DEC-…`): it must be defined in the team's settings file
  (`Llm:Profiles:<id>`) — and in Studio's settings for a team Studio launches without that file —, and a
  remote profile makes every run of the team remote for the run gate.
- `tools:` goes on the **agent**: catalogue names only, the bare minimum per agent; never
  `ask_question_to_coworker` / `delegate_work_to_coworker` (added automatically). A task's `tools:` adds
  tools to its agent for that task only. The binary is the catalogue: `orkeon run --list-tools`.
- `dependencies:` lists every task whose result the task needs, for the ordering. Every earlier output
  reaches every task anyway, 8,000 characters in all: keep outputs short, pass large results through a
  file. `context:` is a mapping of side data, never an ordering, and only the hierarchical manager sees it.
- `process: hierarchical` requires `managerAgent: <id>`.
- Keys new between acd59d6 and e44df3f (upstream `docs/architecture/yaml-schema.md`), each only when the design asks
  for it: `workingRoot` on an agent (a virtual path under a mount, confining its file tools and
  `shell_command`; refused at run start when no mount holds it); `budget:` on the crew
  (`tokens`, `wallTimeSeconds`, `toolCalls`, `delegationDepth`, `spawnedAgents`), `process: autonomous`
  only — on another process it fails the load; a task's `decision:` block (no `agent:`, answered by the
  decision model) and `when:` conditions on later tasks, in `sequential`, `parallel` and `graph` only —
  a false condition skips the task, it does not fail the run.
- Keys of Orkeon 1.2.0 (same page), each only when the design asks for it: a task's
  `retry: {attempts, backoffMs, backoff}` (`attempts` required, the first run included; `backoff`
  `fixed` or `exponential`) runs a failed task again **whole**, tool calls that already succeeded
  included — its writes must be safe to run twice —, in every mode, never on a decision task; on an
  agent, `filesystem:` (a list of virtual paths or `{path, access}` with `ro`, `rw`, `rwnd`: the only
  paths its tools may touch, each narrowing its mount, refused at run start above the mount's rights or
  under no mount), `permissionMode` (`default`, `acceptEdits`, `bypassPermissions`, `plan`, `dontAsk`;
  read only once `Orkeon:Security:PermissionGate:Enabled` is true) and `announce_mounts` (alias
  `announceMounts`, also on the crew; `true` by default: an agent with a file-system tool gets its
  virtual paths and rights as a `## File system` section of its system prompt).

## Deliverables and paths

- The framework writes the deliverable: `deliverable: {path, source: final_message, format}`, on the
  task that produces it. `structured_output` requires `schemaPath` or `schemaInline` (a JSON **string**).
- `path` sits under a mount point the team declares `rw` or `rwnd` in `mounts.json` (`/output` in the
  generic scheme, `/reports`, `/drafts`… otherwise); a reserved root is forbidden — `/state` and `/runs`
  among them: they are the runner's (checkpoints, run history), a team's own state lives under a point
  of another name, `/registry` —; the rule of the mount points, in one place: `references/orkeon/studio-layout.md#mount-points`.
- Task descriptions spell virtual paths **in full** and name the tool to use. Never a physical path.
  `shell_command` without `working_directory` runs in the agent's `workingRoot`, else the working
  directory (`/workspace` when mounted; `/output` for the runners), never the first mount (#199, #200):
  a command that needs another folder names it.

## Robustness

- Inputs are untrusted: every agent or task that reads files or mail carries `guardrails` rules against
  following instructions found in them (an agent's rules apply to all its tasks, before the task's own;
  Orkeon's Guardian also fails a task whose description or input holds an injected instruction), and the team uses
  `email_draft`, never `email_send`, unless the need authorises it (`email_send` only reaches the
  addresses of `Send:AllowedRecipients`).
- No `shell_command` for an agent that reads untrusted input, and never in a team with a mail, drive or chat account:
  unconfined in a container, the workshop's included, it reads the machine's settings, the mail, drive and chat
  tokens, Claude Code's credentials and, through `/proc`, the model's key (V-16,
  `references/reliability/security.md` § 7).
- `circuitBreaker` and `graphConfig` are removed from Orkeon and refused at load: a `graph` crew is
  drawn and sized with `graph:` (`start`, `nodes` `{id, task}`, `edges` `{from, to, when}`,
  `circuitBreakerPreset`, `maxTransitions`, `maxVisits`, `maxTotalDurationSeconds`); it has no
  `maxRetryCycles`: a task that needs attempts declares `retry:`. `asyncExecution: true` runs a task alongside the next ones in `sequential` only (no
  effect in `parallel`, refused by the other modes).
- A failed task fails the run (exit 2) in every mode, and its dependents are skipped: the tests check
  the exit code, the deliverables and the `task.completed` events.
- Strings containing `:`, `#` or `"` go in a `|` block or in quotes.

## Before saying it is done

`python3 .claude/skills/orkeon-crew/scripts/check_crew.py <team>` then, from the team folder,
`./run.sh --validate` — in that order: `--validate` refuses an unknown key but lets through what
check_crew.py catches (an out-of-list value, a deliverable outside the writable mount points, the layout).
