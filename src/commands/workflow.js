#!/usr/bin/env node
'use strict';

/**
 * skill-kit workflow [lint|dry-run|step] <file.prose>
 *
 * Workflow debugging and testing tools.
 */
function workflow(argv) {
  const [subcommand, ...rest] = argv;

  if (!subcommand) {
    console.error('Usage: skill-kit workflow <lint|dry-run|step> [file.prose]');
    console.error('');
    console.error('Commands:');
    console.error('  lint <file.prose>    Validate .prose syntax and references');
    console.error('  dry-run <file.prose> Show execution trace');
    console.error('  step <file.prose>    Step-through workflow interactively');
    process.exit(1);
  }

  switch (subcommand) {
    case 'lint':
      require('../utils/prose-validator').lint(rest);
      break;
    case 'dry-run':
      require('../utils/prose-interpreter').dryRun(rest);
      break;
    case 'step':
      require('../utils/prose-interpreter').step(rest);
      break;
    default:
      console.error(`Unknown subcommand: ${subcommand}`);
      console.error('Use: lint, dry-run, or step');
      process.exit(1);
  }
}

module.exports = { workflow };
