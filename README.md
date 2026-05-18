# OpenClaw Skill Kit

Developer framework for building, testing, and publishing OpenClaw skills.

OpenClaw skills are executable packages that extend the OpenClaw agent's capabilities. They define trigger conditions, execution steps, and delivery standards through a simple SKILL.md interface.

---

## Installation

```bash
npm install -g openclaw-skill-kit
```

Verify:

```bash
skill-kit --version
```

**Requirements:** Node.js >= 18

---

## Quick Start

### 1. Create a skill project

```bash
skill-kit init my-skill
cd my-skill
```

This generates the standard skill structure:

```
my-skill/
├── SKILL.md          # Agent behavior definition
├── _meta.json        # Skill metadata
├── README.md         # User-facing documentation
├── scripts/
│   └── run.sh        # Execution script
└── references/       # API reference docs (optional)
```

### 2. Define the skill behavior

Edit `SKILL.md` to specify how the agent should trigger and execute your skill.

### 3. Implement the script

Edit `scripts/run.sh` to perform the actual work, communicating with the agent via stdout protocol lines.

### 4. Test locally

```bash
skill-kit test              # Run test suite
skill-kit test --dry-run    # Test without external API calls
skill-kit lint              # Validate skill structure
```

### 5. Publish to ClawHub

```bash
skill-kit publish
```

---

## Commands

| Command | Description |
|---------|-------------|
| `skill-kit init <name>` | Scaffold a new skill project |
| `skill-kit dev` | Watch mode for local development |
| `skill-kit test` | Run skill test suite |
| `skill-kit lint` | Validate SKILL.md, _meta.json, and scripts |
| `skill-kit publish` | Package and publish skill to ClawHub |

---

## Documentation

- [Getting Started](./docs/getting-started.md) — 5-minute tutorial
- [Concepts](./docs/concepts.md) — How skills work
- [Skill Anatomy](./docs/skill-anatomy.md) — File-by-file reference
- [Scripting Protocol](./docs/scripting-protocol.md) — stdout protocol specification
- [Testing](./docs/testing.md) — Writing and running tests
- [CLI Reference](./docs/cli.md) — Full CLI documentation

## Examples

- [Minimal Skill](./docs/examples/minimal-skill.md) — The smallest possible skill
- [API Skill](./docs/examples/api-skill.md) — Calling external APIs
- [Media Skill](./docs/examples/media-skill.md) — Handling media files

---

## License

MIT
