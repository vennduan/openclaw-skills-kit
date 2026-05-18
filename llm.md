# OpenClaw LLM Reference

Developer-focused reference for building, testing, and publishing OpenClaw skills.

Full docs: https://docs.openclaw.ai

---

## Skills

> Full reference: https://docs.openclaw.ai/tools/skills

### What a skill is

A directory containing `SKILL.md` with YAML frontmatter + markdown instructions. OpenClaw loads skills at session start and filters them based on environment, config, and binary presence.

### Load locations (highest → lowest precedence)

```
<workspace>/skills/
<workspace>/.agents/skills/
~/.agents/skills/
~/.openclaw/skills/
bundled skills
skills.load.extraDirs
```

### SKILL.md format

Minimum required:

```yaml
---
name: my-skill
description: One-line description shown to the agent
---

Markdown instructions for the agent...
```

Rules:
- Parser supports **single-line frontmatter keys only**
- `metadata` must be a **single-line JSON object**
- Use `{baseDir}` in instructions to reference the skill folder path

Optional frontmatter keys:

| Key | Description |
|-----|-------------|
| `homepage` | Project URL |
| `user-invocable` | `true\|false` (default: `true`). Exposes skill as user slash command |
| `disable-model-invocation` | `true\|false` (default: `false`). Excludes from model prompt; still available via user invocation |
| `command-dispatch` | `tool` — slash command bypasses model, dispatches directly to a tool |
| `command-tool` | Tool name to invoke when `command-dispatch: tool` is set |
| `command-arg-mode` | `raw` (default). Forwards raw args string. Tool invoked with `{ command, commandName, skillName }` |

### Gating (load-time filters via `metadata.openclaw`)

```yaml
---
name: my-skill
description: Does something useful
metadata: {"openclaw":{"requires":{"bins":["curl","jq"],"env":["MY_API_KEY"]},"primaryEnv":"MY_API_KEY"}}
---
```

| Field | Description |
|-------|-------------|
| `always: true` | Always include, skip other gates |
| `os` | `["darwin","linux","win32"]` — platform filter |
| `requires.bins` | All must exist on PATH |
| `requires.anyBins` | At least one must exist on PATH |
| `requires.env` | Env var must exist or be provided in config |
| `requires.config` | `openclaw.json` paths that must be truthy |
| `primaryEnv` | Linked to `skills.entries.<name>.apiKey` |
| `install` | Installer specs (see below) |

If no `metadata.openclaw` present, skill is always eligible.

Note: `requires.bins` checked on host at load time. If agent is sandboxed, binary must also exist inside container — install via `agents.defaults.sandbox.docker.setupCommand`.

### Installer spec

```yaml
metadata: {"openclaw":{"requires":{"bins":["mytool"]},"install":[{"id":"brew","kind":"brew","formula":"mytool","bins":["mytool"],"label":"Install mytool"}]}}
```

Installer `kind` options: `brew`, `node`, `uv`, `go`, `download`

Download fields: `url` (required), `archive` (`tar.gz|tar.bz2|zip`), `extract` (default: auto), `stripComponents`, `targetDir` (default: `~/.openclaw/tools/<skillKey>`)

Installer preference order: Homebrew → uv → node manager → go → download

### Plugins shipping skills

List skill directories in `openclaw.plugin.json`. Plugin skills load at plugin-enable time, at same precedence as `skills.load.extraDirs`. Gate via `metadata.openclaw.requires.config`.

### Security

- `skills.entries.*.env` and `*.apiKey` inject secrets into host process (not sandbox) — keep out of prompts and logs
- Workspace/extra-dir discovery only accepts paths whose realpath stays inside configured root
- Gateway-backed installs run dangerous-code scanner; critical findings block by default

---

## Creating Skills

> Full reference: https://docs.openclaw.ai/tools/creating-skills

```bash
mkdir -p ~/.openclaw/workspace/skills/my-skill
# create SKILL.md inside

/new                              # reload in new session
openclaw gateway restart          # or restart gateway
openclaw skills list              # verify loaded
openclaw agent --message "..."    # test
```

### Best practices

- Be concise — instruct what to do, not how to be an AI
- If using `exec`, prevent arbitrary command injection from untrusted input
- Test with `openclaw agent --message "..."` before publishing

---

## Skills Config

> Full reference: https://docs.openclaw.ai/tools/skills-config

```json
{
  "skills": {
    "allowBundled": ["gemini"],
    "load": {
      "extraDirs": ["~/my-skills"],
      "watch": true,
      "watchDebounceMs": 250
    },
    "install": {
      "preferBrew": true,
      "nodeManager": "npm"
    },
    "entries": {
      "my-skill": {
        "enabled": true,
        "apiKey": { "source": "env", "provider": "default", "id": "MY_API_KEY" },
        "env": { "MY_API_KEY": "value" },
        "config": { "endpoint": "https://..." }
      }
    }
  }
}
```

| Field | Description |
|-------|-------------|
| `allowBundled` | Allowlist for bundled skills only; workspace skills unaffected |
| `load.extraDirs` | Additional skill directories (lowest precedence) |
| `load.watch` | Auto-refresh on file change (default: `true`) |
| `entries.<key>.enabled` | `false` disables even bundled/installed skills |
| `entries.<key>.env` | Env vars injected per agent run (only if not already set) |
| `entries.<key>.apiKey` | Convenience for `primaryEnv`. Plaintext string or `SecretRef { source, provider, id }` |
| `entries.<key>.config` | Custom per-skill config bag |
| `install.nodeManager` | `npm\|pnpm\|yarn\|bun` (default: `npm`) |

Key under `entries` = skill name by default. If skill defines `metadata.openclaw.skillKey`, use that key instead.

**Sandboxed skills**: `skills.entries.<skill>.env/apiKey` apply to host runs only. For sandboxed runs, use `agents.defaults.sandbox.docker.env` or bake env into custom image.

---

## Slash Commands (skill-relevant)

> Full reference: https://docs.openclaw.ai/tools/slash-commands

Commands relevant to skill development and testing:

| Command | Description |
|---------|-------------|
| `/new [model]` | Start new session (picks up skill changes) |
| `/skill <name> [input]` | Run a skill by name |
| `/tools [compact\|verbose]` | Show what current agent can use right now |
| `/skills list` | List loaded skills |
| `/stop` | Abort current run |
| `/status` | Runtime status |
| `/debug show\|set\|unset\|reset` | Runtime-only config overrides (requires `commands.debug: true`) |
| `/config show\|get\|set\|unset` | Read/write `openclaw.json` (requires `commands.config: true`) |

Skill slash commands: user-invocable skills exposed as `/skill-name`. Names sanitized to `a-z0-9_` (max 32 chars).

---

## ClawHub

> Full reference: https://docs.openclaw.ai/tools/clawhub  
> Site: https://clawhub.ai

### Install CLI

```bash
npm i -g clawhub
```

### Publish a skill

```bash
clawhub login
clawhub skill publish ./my-skill \
  --slug my-skill \
  --name "My Skill" \
  --version 1.0.0 \
  --changelog "Initial release" \
  --tags latest
```

### Sync all local skills

```bash
clawhub sync --dry-run    # preview
clawhub sync --all        # publish new/updated
clawhub sync --all --bump patch --changelog "fixes"
```

### Install / update

```bash
openclaw skills install <slug>
openclaw skills update --all
clawhub install <slug> [--version <version>] [--force]
clawhub update --all
```

### Publish a plugin from GitHub

```bash
clawhub package publish your-org/your-plugin [--dry-run]
clawhub package publish your-org/your-plugin@v1.0.0
```

Plugin `package.json` must include:
```json
{
  "openclaw": {
    "extensions": ["./index.ts"],
    "compat": {
      "pluginApi": ">=2026.3.24-beta.2",
      "minGatewayVersion": "2026.3.24-beta.2"
    }
  }
}
```

### Key CLI options

| Option | Description |
|--------|-------------|
| `--workdir <dir>` | Working directory |
| `--dir <dir>` | Skills directory relative to workdir (default: `skills`) |
| `--no-input` | Non-interactive mode |
| `CLAWHUB_WORKDIR` | Override default workdir |
| `CLAWHUB_DISABLE_TELEMETRY=1` | Disable sync telemetry |

### Versioning

- Each publish creates a new semver version
- Tags (like `latest`) point to a version
- Update compares local content hash to registry; requires `--force` if local doesn't match any published version
- Installed skills recorded in `.clawhub/lock.json`

---

## OpenProse (`/prose`)

> Full reference: https://docs.openclaw.ai/prose
> Site: https://www.prose.md

Markdown-first multi-agent workflow format. Ships as a plugin.

### Enable

```bash
openclaw plugins enable open-prose
# restart gateway
```

### Commands

```
/prose run <file.prose>
/prose run <handle/slug>
/prose compile <file.prose>
/prose help
```

### Input Block

Define workflow inputs at the top:

```prose
input:
  topic: "AI agents"
  channels: ["baidu", "qichacha"]
  keywords: ["玻璃非球面透镜", "光学镜头"]
```

Reference inputs with `{variable}` syntax: `{topic}`, `{channels}`, etc.

### Session vs Agent

| Block | Use when |
|-------|----------|
| `session: skill-name` | Calling a built skill (search, classify, send message) |
| `agent:` | Running a raw LLM prompt (no skill backing it) |

```prose
# Call a skill
session search:
  skill: search-leads
  prompt: "搜索 {keywords}"

# Run a raw LLM
agent writer:
  model: sonnet
  prompt: "Write a report about {search.results}"
```

### Parallel Execution

```prose
parallel:
  result1 = session: skill-a
    prompt: "Task A"
  result2 = session: skill-b
    prompt: "Task B"
  result3 = session: skill-c
    prompt: "Task C"
```

Results are captured in `result1`, `result2`, `result3` and passed via `context:` or `{result1}`.

### Context Passing

```prose
session step1:
  skill: search-leads
  prompt: "搜索目标客户"

session step2:
  skill: classify-leads
  prompt: "分类: {step1.leads}"

# Merge results
agent merge:
  model: sonnet
  prompt: "合并 step1={step1} 和 step2={step2}"
  context: { step1, step2 }
```

### Conditional Execution

```prose
if: "{hasA}" == "true"
then:
  session add-a:
    skill: wecom-add-contacts
    prompt: "添加A级客户"
else:
  session nurture:
    skill: send-nurture
    prompt: "发送培育内容"
```

### Loop / For-Each

```prose
# Process each lead
for_each: leads
do:
  session process:
    skill: classify-lead
    prompt: "分类这个客户: {item}"
```

### Saving and Loading State

```prose
session search:
  skill: search-leads
  prompt: "搜索"
  save: search-results.json   # Save result to file

# Later session can load it
session classify:
  skill: classify-leads
  load: search-results.json   # Load previous result
  prompt: "分类"
```

### Error Handling

```prose
session risky:
  skill: external-api
  prompt: "调用API"
  timeout: 30s
  on_error:
    retry: 3
    delay: 5s
    fallback: session manual-review
```

### Minimal `.prose` file

```prose
input topic: "What to research?"

agent researcher:
  model: sonnet
  prompt: "Research thoroughly."

agent writer:
  model: opus
  prompt: "Write concise summary."

parallel:
  findings = session: researcher
    prompt: "Research {topic}."
  draft = session: writer
    prompt: "Summarize {topic}."

session "Merge findings + draft."
context: { findings, draft }
```

### Calling Skills from OpenProse

```prose
# Basic: call a skill by name
session search:
  skill: search-leads
  prompt: "搜索玻璃非球面透镜客户"

# With input variables
input:
  keywords: ["玻璃非球面透镜", "光学镜片"]

session search:
  skill: search-leads
  prompt: "搜索 {keywords}"

# Capture result
session search:
  skill: search-leads
  prompt: "搜索客户"
lead-list = search.results   # Store in variable
```

### OpenClaw tool mapping

| OpenProse | OpenClaw tool |
|-----------|---------------|
| Spawn session | `sessions_spawn` |
| File read/write | `read` / `write` |
| Web fetch | `web_fetch` |

If tool allowlist blocks these, OpenProse programs will fail.

Treat `.prose` files like code — review before running.

### See Also

- [OpenProse Workflow Orchestration](../docs/openprose-workflows.md) — Practical guide for multi-skill workflows
- [Skill Anatomy](./skill-anatomy.md) — Building skills that work well with OpenProse

