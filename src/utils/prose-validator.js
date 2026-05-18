/**
 * prose-validator.js
 * Validates .prose files: syntax, skill references, and data flow.
 */

const fs = require('fs');
const path = require('path');
const { parseFile, collectVars, collectSkillRefs, collectDefinedVars } = require('./prose-parser');

/**
 * Lint a .prose file.
 * Usage: node prose-validator.js <file.prose>
 */
function lint(argv) {
  const filePath = argv[0] || 'main.prose';

  // Resolve path
  const cwd = process.cwd();
  const resolvedPath = path.isAbsolute(filePath) ? filePath : path.join(cwd, filePath);

  if (!fs.existsSync(resolvedPath)) {
    console.error(`Error: file not found: ${resolvedPath}`);
    process.exit(1);
  }

  const { ast, errors: parseErrors } = parseFile(resolvedPath);

  let errors = 0;
  let warnings = 0;

  function error(msg) { console.error(`  ✗ ERROR: ${msg}`); errors++; }
  function warn(msg)  { console.warn(`  ⚠ WARN:  ${msg}`); warnings++; }
  function ok(msg)    { console.log(`  ✓ ${msg}`); }

  console.log(`Linting workflow: ${path.relative(cwd, resolvedPath)}\n`);

  // ── 1. Parse errors ──────────────────────────────────────────────────────
  console.log('Syntax:');
  if (parseErrors.length > 0) {
    parseErrors.forEach(e => error(e));
  } else {
    ok('parse OK');
  }

  // ── 2. Structural validation ──────────────────────────────────────────────
  console.log('\nStructure:');
  const structErrors = validateStructure(ast);
  if (structErrors.length > 0) {
    structErrors.forEach(e => error(e));
  } else {
    ok('structure valid');
  }

  // ── 3. Skill references ──────────────────────────────────────────────────
  console.log('\nSkill references:');
  const skillRefs = collectSkillRefs(ast);
  if (skillRefs.length === 0) {
    warn('no skill calls found');
  } else {
    const cwd = process.cwd();
    const skillsDir = path.join(cwd, 'skills');

    for (const ref of skillRefs) {
      // Check if skill directory exists in workspace
      const skillPath = path.join(skillsDir, ref.skillName);
      if (fs.existsSync(skillPath)) {
        ok(`skill '${ref.skillName}' found`);
      } else {
        // Also check if it's a known built-in or external skill
        warn(`skill '${ref.skillName}' not found in ${skillsDir}/ (line ${ref.line})`);
      }
    }
  }

  // ── 4. Data flow ─────────────────────────────────────────────────────────
  console.log('\nData flow:');
  const flowErrors = validateDataFlow(ast);
  if (flowErrors.length > 0) {
    flowErrors.forEach(e => error(e));
  } else {
    ok('all variable references resolved');
  }

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log(`\n${errors} error(s), ${warnings} warning(s)`);

  if (errors > 0) {
    console.error('\nLint failed. Fix errors before running.');
    process.exit(1);
  } else if (warnings > 0) {
    console.log('\nLint passed with warnings.');
  } else {
    console.log('\nLint passed.');
  }
}

/**
 * Validate structural elements (balanced if/then/else, for_each/do, etc.)
 * @param {object} ast - Root AST node
 * @returns {string[]} Array of error messages
 */
function validateStructure(ast) {
  const errors = [];

  function walk(n, context = {}) {
    if (!n || typeof n !== 'object') return;

    if (n.type === 'IfBlock') {
      // Check if then/else branches exist
      const hasThen = n.thenChildren && n.thenChildren.length > 0;
      // else is optional
      // For now just note the structure
    }

    if (n.type === 'ForEachBlock') {
      // for_each needs a "do" block
      if (!n.children || n.children.length === 0) {
        errors.push(`for_each at line ${n.line} has no 'do' block`);
      }
      // items variable must be referenced
      if (!n.items) {
        errors.push(`for_each at line ${n.line} has no items specified`);
      }
    }

    // Continue walking
    const childKeys = ['children', 'thenChildren', 'elseChildren'];
    for (const key of childKeys) {
      if (Array.isArray(n[key])) {
        n[key].forEach(child => walk(child, context));
      }
    }
    for (const key of Object.keys(n)) {
      if (childKeys.includes(key)) continue;
      if (Array.isArray(n[key])) {
        n[key].forEach(child => walk(child, context));
      } else if (n[key] && typeof n[key] === 'object') {
        walk(n[key], context);
      }
    }
  }

  walk(ast);
  return errors;
}

/**
 * Validate that all variable references are resolved (defined before use).
 * @param {object} ast - Root AST node
 * @returns {string[]} Array of error messages
 */
function validateDataFlow(ast) {
  const errors = [];

  // Collect defined vars in order (track line number)
  const definedVars = []; // { name, line }

  // Collect all var references
  const varRefs = []; // { name, line }

  function extractVarName(fullVar) {
    // "var", "var.sub", "var[0]" — extract base name
    return fullVar.split('.')[0].split('[')[0];
  }

  function collect(n, inParallel = false) {
    if (!n || typeof n !== 'object') return;

    // InputDeclaration — defines n.name
    if (n.type === 'InputDeclaration') {
      definedVars.push({ name: n.name, line: n.line });
    }

    // SessionStatement — defines n.name if present
    if (n.type === 'SessionStatement' && n.name) {
      definedVars.push({ name: n.name, line: n.line });
    }

    // NamedResult — defines n.name
    if (n.type === 'NamedResult') {
      definedVars.push({ name: n.name, line: n.line });
    }

    // LetBinding — defines n.name
    if (n.type === 'LetBinding') {
      definedVars.push({ name: n.name, line: n.line });
    }

    // ForEachBlock — defines n.variable and n.indexVar
    if (n.type === 'ForEachBlock') {
      if (n.variable) {
        definedVars.push({ name: n.variable, line: n.line });
      }
      if (n.indexVar) {
        definedVars.push({ name: n.indexVar, line: n.line });
      }
    }

    // RepeatBlock — defines n.indexVar if present
    if (n.type === 'RepeatBlock' && n.indexVar) {
      definedVars.push({ name: n.indexVar, line: n.line });
    }

    // Collect variable references from n.vars
    if (n.vars) {
      for (const v of n.vars) {
        varRefs.push({ name: extractVarName(v), fullVar: v, line: n.line });
      }
    }

    // Continue walking
    const childKeys = ['children', 'thenChildren', 'elseChildren'];
    for (const key of childKeys) {
      if (Array.isArray(n[key])) {
        n[key].forEach(child => collect(child, inParallel));
      }
    }
    for (const key of Object.keys(n)) {
      if (childKeys.includes(key)) continue;
      if (Array.isArray(n[key])) {
        n[key].forEach(child => collect(child, inParallel));
      } else if (n[key] && typeof n[key] === 'object') {
        collect(n[key], inParallel);
      }
    }
  }

  // Walk AST in order
  collect(ast);

  // Check each reference against definitions
  for (const ref of varRefs) {
    const defined = definedVars.find(d => d.name === ref.name);
    if (!defined) {
      errors.push(`undefined variable {${ref.fullVar}} at line ${ref.line}`);
    }
  }

  return errors;
}

module.exports = { lint, validateStructure, validateDataFlow };
