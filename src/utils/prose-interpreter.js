/**
 * prose-interpreter.js
 * Dry-run traces and interactive step-through for .prose workflows.
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { parseFile } = require('./prose-parser');

let stepCounter = 0;
let indent = '';

/**
 * Format a value for display (shorten long strings)
 */
function fmt(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string' && v.length > 40) return `"${v.slice(0, 40)}..."`;
  if (typeof v === 'string') return `"${v}"`;
  if (Array.isArray(v)) {
    if (v.length > 5) return `[${v.slice(0, 5).map(fmt).join(', ')}...]`;
    return `[${v.map(fmt).join(', ')}]`;
  }
  return String(v);
}

/**
 * Render a prompt string with variables replaced
 */
function renderPrompt(prompt, context) {
  return prompt.replace(/\{([^}]+)\}/g, (match, varPath) => {
    return `{${varPath}}`;
  });
}

/**
 * Render input context for display
 */
function renderContext(ctx) {
  const lines = [];
  for (const [k, v] of Object.entries(ctx)) {
    if (k.endsWith('_vars')) continue;
    lines.push(`  ${k}: ${fmt(v)}`);
  }
  return lines.join('\n');
}

/**
 * Dry-run: show static trace of workflow execution.
 */
function dryRun(argv) {
  const filePath = argv[0] || 'main.prose';
  const cwd = process.cwd();
  const resolvedPath = path.isAbsolute(filePath) ? filePath : path.join(cwd, filePath);

  if (!fs.existsSync(resolvedPath)) {
    console.error(`Error: file not found: ${resolvedPath}`);
    process.exit(1);
  }

  const { ast, errors: parseErrors } = parseFile(resolvedPath);

  if (parseErrors.length > 0) {
    console.error('Parse errors:');
    parseErrors.forEach(e => console.error(`  ${e}`));
    process.exit(1);
  }

  console.log(`Workflow trace: ${path.relative(cwd, resolvedPath)}\n`);
  stepCounter = 0;
  indent = '';

  // Collect input block
  const inputBlock = ast.children.find(n => n.type === 'InputBlock');
  if (inputBlock) {
    stepCounter++;
    console.log(`  [${stepCounter}] input:`);
    for (const [k, v] of Object.entries(inputBlock.content)) {
      if (k.endsWith('_vars')) continue;
      console.log(`        ${k}: ${fmt(v)}`);
    }
  }

  // Trace remaining steps
  const mainSteps = ast.children.filter(n => n.type !== 'InputBlock');
  for (const step of mainSteps) {
    traceNode(step);
  }

  console.log(`\nTotal steps: ${stepCounter}`);
}

/**
 * Trace a node and its children (non-interactive dry-run)
 */
function traceNode(node, label = null) {
  if (!node || typeof node !== 'object') return;

  if (node.type === 'ParallelBlock') {
    stepCounter++;
    const num = stepCounter;
    console.log(`${indent}  [${num}] parallel:`);
    const savedIndent = indent;
    indent = indent + '        ';
    if (node.children) {
      node.children.forEach((child, i) => {
        const prefix = i === node.children.length - 1 ? '└─' : '├─';
        const childLabel = child.name || child.skillName || child.type;
        if (child.type === 'SessionCall') {
          console.log(`${indent}${prefix} [${num}${String.fromCharCode(97 + i)}] session: ${child.skillName || child.name} (${childLabel})`);
        } else if (child.type === 'AgentCall') {
          console.log(`${indent}${prefix} [${num}${String.fromCharCode(97 + i)}] agent: ${child.model || 'sonnet'} (${childLabel})`);
        } else {
          console.log(`${indent}${prefix} [${num}${String.fromCharCode(97 + i)}] ${child.type} (${childLabel})`);
        }
        // Show prompt preview if available
        if (child.props && child.props.prompt) {
          const preview = child.props.prompt.slice(0, 50);
          console.log(`${indent}   "${preview}${child.props.prompt.length > 50 ? '...' : ''}"`);
        }
      });
    }
    indent = savedIndent;
    return;
  }

  if (node.type === 'SessionCall') {
    stepCounter++;
    const skillName = node.skillName || '(unknown)';
    const name = node.name;
    console.log(`${indent}  [${stepCounter}] session: ${skillName} → ${name}`);
    if (node.props && node.props.prompt) {
      const preview = node.props.prompt.slice(0, 60);
      console.log(`${indent}      prompt: "${preview}${node.props.prompt.length > 60 ? '...' : ''}"`);
    }
    if (node.props && node.props.for_each) {
      console.log(`${indent}      for_each: ${node.props.for_each}`);
    }
    return;
  }

  if (node.type === 'AgentCall') {
    stepCounter++;
    const name = node.name;
    const model = node.model || 'sonnet';
    console.log(`${indent}  [${stepCounter}] agent: ${name} (model: ${model})`);
    if (node.props && node.props.prompt) {
      const preview = node.props.prompt.slice(0, 60);
      console.log(`${indent}      prompt: "${preview}${node.props.prompt.length > 60 ? '...' : ''}"`);
    }
    return;
  }

  if (node.type === 'IfBlock') {
    stepCounter++;
    const num = stepCounter;
    console.log(`${indent}  [${num}] if: ${node.condition}`);
    console.log(`${indent}      → then branch`);
    if (node.thenChildren) {
      const savedIndent = indent;
      indent = indent + '        ';
      node.thenChildren.forEach(child => traceNode(child));
      indent = savedIndent;
    }
    if (node.elseChildren && node.elseChildren.length > 0) {
      console.log(`${indent}      → else branch`);
      const savedIndent = indent;
      indent = indent + '        ';
      node.elseChildren.forEach(child => traceNode(child));
      indent = savedIndent;
    }
    return;
  }

  if (node.type === 'ForEachBlock') {
    stepCounter++;
    const num = stepCounter;
    console.log(`${indent}  [${num}] for_each: ${node.items}`);
    console.log(`${indent}      → do block`);
    if (node.children) {
      const savedIndent = indent;
      indent = indent + '        ';
      node.children.forEach(child => traceNode(child));
      indent = savedIndent;
    }
    return;
  }

  // Default: just show type
  if (node.type !== 'Root' && node.type !== 'InputBlock') {
    stepCounter++;
    console.log(`${indent}  [${stepCounter}] ${node.type}`);
  }

  // Walk children
  if (node.children) {
    node.children.forEach(child => traceNode(child));
  }
  if (node.thenChildren) {
    node.thenChildren.forEach(child => traceNode(child));
  }
  if (node.elseChildren) {
    node.elseChildren.forEach(child => traceNode(child));
  }
}

/**
 * Interactive step-through mode.
 */
async function step(argv) {
  const filePath = argv[0] || 'main.prose';
  const cwd = process.cwd();
  const resolvedPath = path.isAbsolute(filePath) ? filePath : path.join(cwd, filePath);

  if (!fs.existsSync(resolvedPath)) {
    console.error(`Error: file not found: ${resolvedPath}`);
    process.exit(1);
  }

  const { ast, errors: parseErrors } = parseFile(resolvedPath);

  if (parseErrors.length > 0) {
    console.error('Parse errors:');
    parseErrors.forEach(e => console.error(`  ${e}`));
    process.exit(1);
  }

  console.log(`Workflow step-through: ${path.relative(cwd, resolvedPath)}\n`);
  console.log('Controls: [Enter] Execute  |  [v] View input  |  [s] Skip  |  [q] Quit\n');

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const promptUser = (question) => new Promise(resolve => {
    rl.question(question, answer => resolve(answer));
  });

  stepCounter = 0;

  // Step through input block first
  const inputBlock = ast.children.find(n => n.type === 'InputBlock');
  if (inputBlock) {
    stepCounter++;
    console.log(`\n=== Step [${stepCounter}]: input block ===`);
    console.log(renderContext(inputBlock.content));

    const action = await promptUser('▶ Execute? [Y/n/v/s/q] ');
    if (action.toLowerCase() === 'q') {
      console.log('Aborted.');
      rl.close();
      return;
    }
    if (action.toLowerCase() === 'n') {
      console.log('  Skipped.');
    } else if (action.toLowerCase() === 'v') {
      console.log('\n--- Input Context ---');
      console.log(renderContext(inputBlock.content));
      console.log('');
      const action2 = await promptUser('▶ Execute? [Y/n/s/q] ');
      if (action2.toLowerCase() === 'q') {
        console.log('Aborted.');
        rl.close();
        return;
      }
      if (action2.toLowerCase() === 'n') {
        console.log('  Skipped.');
      }
    }
  }

  // Step through remaining nodes
  const mainSteps = ast.children.filter(n => n.type !== 'InputBlock');
  for (const step of mainSteps) {
    const done = await stepNode(step, rl, promptUser);
    if (done) break;
  }

  console.log('\n\nWorkflow complete.');
  rl.close();
}

/**
 * Step through a single node (interactive mode)
 */
async function stepNode(node, rl, promptUser) {
  if (!node || typeof node !== 'object') return false;

  if (node.type === 'ParallelBlock') {
    stepCounter++;
    console.log(`\n=== Step [${stepCounter}]: parallel (${node.children ? node.children.length : 0} branches) ===`);

    const action = await promptUser('▶ Execute all branches? [Y/n/v/s/q] ');
    if (handleQuit(action)) return true;
    if (action.toLowerCase() === 'n') {
      console.log('  Skipped.');
      return false;
    }
    if (action.toLowerCase() === 'v') {
      console.log('\n--- Parallel Branches ---');
      if (node.children) {
        node.children.forEach((child, i) => {
          if (child.type === 'SessionCall') {
            console.log(`  [${i}] session: ${child.skillName || child.name} → ${child.name}`);
          } else if (child.type === 'AgentCall') {
            console.log(`  [${i}] agent: ${child.name} (${child.model || 'sonnet'})`);
          } else {
            console.log(`  [${i}] ${child.type}`);
          }
        });
      }
      const action2 = await promptUser('▶ Execute all? [Y/n/s/q] ');
      if (handleQuit(action2)) return true;
      if (action2.toLowerCase() === 'n') return false;
    }

    // Execute all branches (show step numbers)
    if (node.children) {
      const savedIndent = indent;
      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        const prefix = i === node.children.length - 1 ? '└─' : '├─';
        if (child.type === 'SessionCall') {
          console.log(`${savedIndent}${prefix} [${stepCounter}${String.fromCharCode(97 + i)}] session: ${child.skillName || child.name}`);
        } else if (child.type === 'AgentCall') {
          console.log(`${savedIndent}${prefix} [${stepCounter}${String.fromCharCode(97 + i)}] agent: ${child.model || 'sonnet'}`);
        }
      }
      indent = savedIndent;
    }
    return false;
  }

  if (node.type === 'SessionCall') {
    stepCounter++;
    const skillName = node.skillName || '(unknown)';
    console.log(`\n=== Step [${stepCounter}]: session: ${skillName} ===`);

    if (node.props) {
      if (node.props.prompt) {
        console.log(`  prompt: "${node.props.prompt.slice(0, 80)}${node.props.prompt.length > 80 ? '...' : ''}"`);
      }
      if (node.props.for_each) {
        console.log(`  for_each: ${node.props.for_each}`);
      }
      if (node.props.save) {
        console.log(`  save: ${node.props.save}`);
      }
    }

    const action = await promptUser('▶ Execute? [Y/n/v/s/q] ');
    if (handleQuit(action)) return true;
    if (action.toLowerCase() === 'n') {
      console.log('  Skipped.');
      return false;
    }
    if (action.toLowerCase() === 'v') {
      console.log('\n--- Session Properties ---');
      console.log(JSON.stringify(node.props, null, 2));
      const action2 = await promptUser('▶ Execute? [Y/n/s/q] ');
      if (handleQuit(action2)) return true;
      if (action2.toLowerCase() === 'n') {
        console.log('  Skipped.');
        return false;
      }
    }

    console.log(`  → Would call skill '${skillName}'`);
    return false;
  }

  if (node.type === 'AgentCall') {
    stepCounter++;
    const model = node.model || 'sonnet';
    console.log(`\n=== Step [${stepCounter}]: agent: ${node.name} (${model}) ===`);

    if (node.props && node.props.prompt) {
      console.log(`  prompt: "${node.props.prompt.slice(0, 80)}${node.props.prompt.length > 80 ? '...' : ''}"`);
    }

    const action = await promptUser('▶ Execute? [Y/n/v/s/q] ');
    if (handleQuit(action)) return true;
    if (action.toLowerCase() === 'n') {
      console.log('  Skipped.');
      return false;
    }
    if (action.toLowerCase() === 'v') {
      console.log('\n--- Agent Properties ---');
      console.log(JSON.stringify(node.props, null, 2));
      const action2 = await promptUser('▶ Execute? [Y/n/s/q] ');
      if (handleQuit(action2)) return true;
      if (action2.toLowerCase() === 'n') {
        console.log('  Skipped.');
        return false;
      }
    }

    console.log(`  → Would run LLM (model: ${model})`);
    return false;
  }

  if (node.type === 'IfBlock') {
    stepCounter++;
    console.log(`\n=== Step [${stepCounter}]: if: ${node.condition} ===`);

    const action = await promptUser('▶ Evaluate condition? [Y/n/v/s/q] ');
    if (handleQuit(action)) return true;
    if (action.toLowerCase() === 'n') {
      console.log('  Skipped.');
      return false;
    }
    if (action.toLowerCase() === 'v') {
      console.log(`\n--- Condition: ${node.condition} ---`);
      console.log('  (Cannot evaluate {var} references without runtime context)');
      const action2 = await promptUser('▶ Proceed with then branch? [Y/n/s/q] ');
      if (handleQuit(action2)) return true;
      if (action2.toLowerCase() === 'n') return false;
    }

    console.log(`  → Would evaluate: ${node.condition}`);
    if (node.thenChildren) {
      console.log('  → Executing then branch:');
      for (const child of node.thenChildren) {
        const done = await stepNode(child, rl, promptUser);
        if (done) return true;
      }
    }
    if (node.elseChildren && node.elseChildren.length > 0) {
      console.log('  → else branch (skipped in dry-run):');
    }
    return false;
  }

  if (node.type === 'ForEachBlock') {
    stepCounter++;
    console.log(`\n=== Step [${stepCounter}]: for_each: ${node.items} ===`);

    const action = await promptUser('▶ Execute loop? [Y/n/v/s/q] ');
    if (handleQuit(action)) return true;
    if (action.toLowerCase() === 'n') {
      console.log('  Skipped.');
      return false;
    }
    if (action.toLowerCase() === 'v') {
      console.log(`\n--- Loop: ${node.items} ---`);
      console.log('  (Cannot evaluate {var} without runtime context)');
      const action2 = await promptUser('▶ Proceed with do block? [Y/n/s/q] ');
      if (handleQuit(action2)) return true;
      if (action2.toLowerCase() === 'n') return false;
    }

    console.log(`  → Would iterate over: ${node.items}`);
    if (node.children) {
      for (const child of node.children) {
        const done = await stepNode(child, rl, promptUser);
        if (done) return true;
      }
    }
    return false;
  }

  // Default: skip unknown nodes
  return false;
}

function handleQuit(action) {
  return action.toLowerCase() === 'q';
}

module.exports = { dryRun, step };
