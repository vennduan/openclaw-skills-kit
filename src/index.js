#!/usr/bin/env node
'use strict';

const pkg = require('../package.json');
const [,, command, ...args] = process.argv;

const USAGE = `
Usage: skill-kit <command> [options]

Commands:
  init <name>    Generate a new skill project skeleton
  init workflow <name>  Generate a workflow skill project
  dev            Watch mode for local development
  test           Run skill test suite
  lint           Check SKILL.md, _meta.json, and script compliance
  publish        Package and publish skill to ClawHub
  workflow       Workflow debugging: lint, dry-run, step

Options:
  --version      Show version
  --help         Show help

Run \`skill-kit <command> --help\` for command-specific help.
`.trim();

switch (command) {
  case 'init':
    require('./commands/init').init(args);
    break;
  case 'dev':
    require('./commands/dev').dev(args);
    break;
  case 'test':
    require('./commands/test').test(args);
    break;
  case 'lint':
    require('./commands/lint').lint(args);
    break;
  case 'workflow':
    require('./commands/workflow').workflow(args);
    break;
  case 'publish':
    require('./commands/publish').publish(args).catch(e => {
      console.error(e.message);
      process.exit(1);
    });
    break;
  case '--version':
  case '-v':
    console.log(pkg.version);
    break;
  case '--help':
  case '-h':
  case undefined:
    console.log(USAGE);
    break;
  default:
    console.error(`Unknown command: ${command}\n`);
    console.log(USAGE);
    process.exit(1);
}
