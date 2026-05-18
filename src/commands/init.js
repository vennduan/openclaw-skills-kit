#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

/**
 * skill-kit init [workflow] <name>
 * Generates a skill project skeleton.
 * With "workflow" argument: creates a workflow skill (orchestrates multiple skills via OpenProse).
 * Without argument: creates a standard single-skill.
 */
function init(argv) {
  // Determine template type
  let name;
  let template = 'skill';

  if (argv.length === 0) {
    console.error('Error: skill name is required.\n  Usage: skill-kit init <name>\n         skill-kit init workflow <name>');
    process.exit(1);
  }

  if (argv[0] === 'workflow') {
    template = 'workflow';
    name = argv[1];
  } else {
    name = argv[0];
  }

  if (!name) {
    console.error(`Error: ${template === 'workflow' ? 'workflow' : 'skill'} name is required.`);
    process.exit(1);
  }

  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    console.error(`Error: name must be kebab-case (lowercase letters, digits, hyphens).\n  Got: "${name}"`);
    process.exit(1);
  }

  const targetDir = path.resolve(process.cwd(), name);

  if (fs.existsSync(targetDir)) {
    console.error(`Error: directory "${name}" already exists.`);
    process.exit(1);
  }

  console.log(`Creating ${template} "${name}"...`);

  if (template === 'workflow') {
    initWorkflow(name, targetDir);
  } else {
    initSkill(name, targetDir);
  }
}

function initSkill(name, targetDir) {
  // Create directory structure
  const dirs = [
    targetDir,
    path.join(targetDir, 'scripts'),
    path.join(targetDir, 'references'),
  ];
  dirs.forEach(d => fs.mkdirSync(d, { recursive: true }));

  // Write SKILL.md
  fs.writeFileSync(
    path.join(targetDir, 'SKILL.md'),
    generateSkillMd(name)
  );

  // Write _meta.json
  fs.writeFileSync(
    path.join(targetDir, '_meta.json'),
    JSON.stringify(generateMeta(name), null, 2) + '\n'
  );

  // Write scripts/run.sh
  const scriptPath = path.join(targetDir, 'scripts', 'run.sh');
  fs.writeFileSync(scriptPath, generateScript(name));
  fs.chmodSync(scriptPath, '755');

  // Write README.md
  fs.writeFileSync(
    path.join(targetDir, 'README.md'),
    generateReadme(name)
  );

  console.log(`\nSkill "${name}" created successfully!\n`);
  console.log('Project structure:');
  console.log(`  ${name}/`);
  console.log('  ├── SKILL.md');
  console.log('  ├── _meta.json');
  console.log('  ├── README.md');
  console.log('  ├── scripts/');
  console.log('  │   └── run.sh');
  console.log('  └── references/');
  console.log('\nNext steps:');
  console.log(`  cd ${name}`);
  console.log('  # Edit SKILL.md to define agent behavior');
  console.log('  # Edit scripts/run.sh to implement your skill');
  console.log('  skill-kit test    # Run tests locally');
  console.log('  skill-kit publish # Publish to ClawHub');
}

function initWorkflow(name, targetDir) {
  // Create directory structure
  const dirs = [
    targetDir,
    path.join(targetDir, 'workflows'),
    path.join(targetDir, 'steps'),
  ];
  dirs.forEach(d => fs.mkdirSync(d, { recursive: true }));

  // Write SKILL.md (embeds the .prose workflow)
  fs.writeFileSync(
    path.join(targetDir, 'SKILL.md'),
    generateWorkflowSkillMd(name)
  );

  // Write _meta.json
  fs.writeFileSync(
    path.join(targetDir, '_meta.json'),
    JSON.stringify(generateWorkflowMeta(name), null, 2) + '\n'
  );

  // Write example .prose workflow
  fs.writeFileSync(
    path.join(targetDir, 'workflows', 'main.prose'),
    generateExampleProse(name)
  );

  // Write README.md
  fs.writeFileSync(
    path.join(targetDir, 'README.md'),
    generateWorkflowReadme(name)
  );

  console.log(`\nWorkflow "${name}" created successfully!\n`);
  console.log('Project structure:');
  console.log(`  ${name}/`);
  console.log('  ├── SKILL.md           # OpenProse workflow (can be called via /skill or /prose)');
  console.log('  ├── _meta.json');
  console.log('  ├── README.md');
  console.log('  ├── workflows/');
  console.log('  │   └── main.prose     # Edit this to define your workflow');
  console.log('  └── steps/            # Optional: put reusable step scripts here');
  console.log('\nNext steps:');
  console.log(`  cd ${name}`);
  console.log('  # Edit workflows/main.prose to define your workflow');
  console.log('  # Use /prose run workflows/main.prose to test');
  console.log('  # Or /skill ' + name + ' once published to ClawHub');
}

function generateSkillMd(name) {
  const serviceName = name.toUpperCase().replace(/-/g, '_');
  return `---
name: ${name}
description: TODO: one-line description of what this skill does
homepage: https://github.com/your-org/${name}
metadata: {"requires":{"bins":["curl","jq"],"env":["${serviceName}_API_KEY"]},"primaryEnv":"${serviceName}_API_KEY"}
---

## Trigger

Describe when the agent should invoke this skill.

## Parameters

Before calling the script, collect the following from the user:
- **param1**: Description of required parameter (required)
- **param2**: Description of optional parameter (optional, default: value)

## Execution

\`\`\`bash
./scripts/run.sh "$param1" "$param2"
\`\`\`

Handle stdout protocol lines:
- \`TASK_SUBMITTED\`: Confirm to the user that the task has started
- \`STATUS_UPDATE\`: Forward progress messages to the user immediately
- \`VIDEO_URL=<url>\`: Present the result URL to the user
- \`LOCAL_FILE=<path>\`: Inform the user of the local file path
- \`POLL_TIMEOUT\`: Guide the user to check the service console
- \`ERROR\` (stderr): Display the error and suggest next steps

## Delivery Standard

**Success**: [Describe what a successful outcome looks like]
**Failure**: [Describe how to handle errors]
`;
}

function generateMeta(name) {
  const serviceName = name.toUpperCase().replace(/-/g, '_');
  return {
    slug: name,
    version: '0.1.0',
    author: 'your-name',
    license: 'MIT',
    requires: {
      bins: ['curl', 'jq'],
      env: [`${serviceName}_API_KEY`],
    },
  };
}

function generateScript(name) {
  const svc = name.toUpperCase().replace(/-/g, '_');
  // Use string concatenation to avoid JS template literal conflicts with bash ${...} syntax
  const lines = [
    '#!/usr/bin/env bash',
    `# ${name}/scripts/run.sh`,
    '# OpenClaw skill script — outputs structured protocol lines to stdout.',
    '# Debug output goes to stderr only (>&2).',
    'set -euo pipefail',
    '',
    '# ── Parameters ──────────────────────────────────────────────────────────────',
    'PARAM1="${1:-}"',
    'PARAM2="${2:-default_value}"',
    '',
    '# ── Environment ──────────────────────────────────────────────────────────────',
    `API_KEY="\${${svc}_API_KEY:?Error: ${svc}_API_KEY is not set}"`,
    `OUTPUT_DIR="\${${svc}_OUTPUT_DIR:-$HOME/Downloads}"`,
    '',
    '# ── Validation ────────────────────────────────────────────────────────────────',
    'if [[ -z "$PARAM1" ]]; then',
    '  echo "ERROR: param1 is required" >&2',
    '  exit 1',
    'fi',
    '',
    '# ── Submit task ───────────────────────────────────────────────────────────────',
    'echo "Submitting task..." >&2',
    '',
    'RESPONSE=$(curl -sf -X POST "https://api.example.com/tasks" \\',
    '  -H "Authorization: Bearer $API_KEY" \\',
    '  -H "Content-Type: application/json" \\',
    '  -d "{\\"param1\\": \\"$PARAM1\\", \\"param2\\": \\"$PARAM2\\"}")',
    '',
    'TASK_ID=$(echo "$RESPONSE" | jq -r \'.task_id\')',
    'echo "TASK_SUBMITTED: task_id=$TASK_ID mode=async"',
    '',
    '# ── Poll for result ───────────────────────────────────────────────────────────',
    `TIMEOUT=\${${svc}_TIMEOUT_MS:-300000}`,
    `POLL_INTERVAL=\${${svc}_POLL_INTERVAL:-5}`,
    'ELAPSED=0',
    '',
    'while (( ELAPSED < TIMEOUT / 1000 )); do',
    '  sleep "$POLL_INTERVAL"',
    '  ELAPSED=$(( ELAPSED + POLL_INTERVAL ))',
    '',
    '  STATUS_RESPONSE=$(curl -sf "https://api.example.com/tasks/$TASK_ID" \\',
    '    -H "Authorization: Bearer $API_KEY")',
    '',
    '  STATUS=$(echo "$STATUS_RESPONSE" | jq -r \'.status\')',
    '  echo "STATUS_UPDATE: [$STATUS] elapsed ${ELAPSED}s" >&2',
    '  echo "STATUS_UPDATE: Generating... (${ELAPSED}s elapsed)"',
    '',
    '  if [[ "$STATUS" == "completed" ]]; then',
    '    RESULT_URL=$(echo "$STATUS_RESPONSE" | jq -r \'.result_url\')',
    '    echo "VIDEO_URL=$RESULT_URL"',
    '    exit 0',
    '  fi',
    '',
    '  if [[ "$STATUS" == "failed" ]]; then',
    '    ERROR_MSG=$(echo "$STATUS_RESPONSE" | jq -r \'.error // "Unknown error"\')',
    '    echo "ERROR: Task failed — $ERROR_MSG" >&2',
    '    exit 1',
    '  fi',
    'done',
    '',
    'echo "POLL_TIMEOUT: task_id=$TASK_ID"',
    'exit 0',
    '',
  ];
  return lines.join('\n');
}

function generateReadme(name) {
  const serviceName = name.toUpperCase().replace(/-/g, '_');
  return `# ${name}

TODO: Brief description of this skill.

## Requirements

- \`curl\` and \`jq\` installed
- A valid API key for the service

## Setup

\`\`\`bash
# Add to ~/.bashrc or ~/.zshrc
export ${serviceName}_API_KEY="your-api-key-here"

# Optional: customize output directory (default: ~/Downloads)
export ${serviceName}_OUTPUT_DIR="/path/to/output"
\`\`\`

## Getting an API Key

TODO: Link to the service's API key page and instructions.

## Usage

This skill is invoked automatically by the OpenClaw agent when you ask it to
[TODO: describe trigger phrase].

## License

MIT
`;
}

function generateWorkflowSkillMd(name) {
  return `---
name: ${name}
description: Orchestrates multiple skills into a ${name} workflow
user-invocable: true
metadata: {"openclaw":{"command-dispatch":"tool","command-tool":"prose_run"}}
---

## Trigger

When the user says "/${name}" or asks to ${name.replace(/-/g, ' ')}.

## Execution

This skill embeds an OpenProse workflow. The workflow orchestrates multiple
sub-skills to complete the full task.

## Workflow

The embedded workflow:

\`\`\`prose
$(cat workflows/main.prose)
\`\`\`

## Sub-Skills Used

List the skills this workflow calls:
- \`skill-a\` — [what it does]
- \`skill-b\` — [what it does]

## Configuration

Describe required environment variables or skill configs.

## Notes

- Treat the .prose file like code — review before running
- The workflow executes real actions (API calls, messages, etc.)
`;
}

function generateWorkflowMeta(name) {
  return {
    slug: name,
    version: '0.1.0',
    author: 'your-name',
    license: 'MIT',
    requires: {
      bins: ['curl', 'jq'],
    },
  };
}

function generateExampleProse(name) {
  return `# ${name} workflow
# Edit this file to define your workflow logic.
# Run with: /prose run workflows/main.prose

input:
  task: "default task"

# ── Step 1: Define your workflow ────────────────────────────
# Use session: skill-name to call skills
# Use agent: to run raw LLM prompts
# Use parallel: to run multiple steps simultaneously
# Use if/then/else for conditional logic

# Example:
# session step1:
#   skill: some-skill
#   prompt: "Do something"
#
# parallel:
#   task-a = session: skill-a
#     prompt: "Task A"
#   task-b = session: skill-b
#     prompt: "Task B"
#
# agent summarize:
#   model: sonnet
#   prompt: "Combine {task-a} and {task-b} into a final result"

session placeholder:
  skill: search-leads
  prompt: "This is a placeholder. Edit workflows/main.prose to define your actual workflow."
`;
}

function generateWorkflowReadme(name) {
  return `# ${name}

An OpenProse workflow skill that orchestrates multiple sub-skills.

## What It Does

TODO: Describe what this workflow does.

## Prerequisites

- OpenProse plugin enabled: \`openclaw plugins enable open-prose\`
- Required skills installed: list them here
- Any required API keys configured

## Usage

### Via slash command (once published to ClawHub)

\`\`\`
/${name}
\`\`\`

### Via /prose directly

\`\`\`bash
/prose run ./workflows/main.prose
\`\`\`

### Edit the workflow

Open \`workflows/main.prose\` and modify the workflow steps.

## Structure

\`\`\`
${name}/
├── workflows/
│   └── main.prose     # Main workflow definition
└── steps/             # Optional: reusable step scripts
    └── step-*.sh
\`\`\`

## Workflow Syntax

See [OpenProse Workflow Orchestration](../../docs/openprose-workflows.md) for
a complete guide to writing .prose workflows.

## License

MIT
`;
}

module.exports = { init };
