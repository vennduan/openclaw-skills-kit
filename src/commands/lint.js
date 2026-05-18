#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { parseFrontmatter } = require('../utils');

/**
 * skill-kit lint
 * Validates SKILL.md frontmatter, _meta.json format, script permissions,
 * and consistency between SKILL.md and _meta.json.
 */
function lint(argv) {
  const cwd = process.cwd();
  let errors = 0;
  let warnings = 0;

  function error(msg) { console.error(`  ✗ ERROR: ${msg}`); errors++; }
  function warn(msg)  { console.warn(`  ⚠ WARN:  ${msg}`); warnings++; }
  function ok(msg)    { console.log(`  ✓ ${msg}`); }

  console.log('Linting skill...\n');

  // ── 1. Check required files exist ──────────────────────────────────────────
  console.log('Files:');
  const requiredFiles = ['SKILL.md', '_meta.json', 'README.md'];
  for (const f of requiredFiles) {
    if (fs.existsSync(path.join(cwd, f))) {
      ok(f);
    } else {
      error(`${f} is missing`);
    }
  }

  const scriptsDir = path.join(cwd, 'scripts');
  if (fs.existsSync(scriptsDir)) {
    ok('scripts/ directory exists');
  } else {
    error('scripts/ directory is missing');
  }

  // ── 2. Parse and validate SKILL.md frontmatter ─────────────────────────────
  console.log('\nSKILL.md:');
  let skillMeta = null;
  const skillMdPath = path.join(cwd, 'SKILL.md');

  if (fs.existsSync(skillMdPath)) {
    const content = fs.readFileSync(skillMdPath, 'utf8');
    const fm = parseFrontmatter(content);

    if (!fm) {
      error('Missing or malformed YAML frontmatter (expected --- delimiters)');
    } else {
      skillMeta = fm;

      // Required fields
      if (fm.name) {
        if (/^[a-z][a-z0-9-]*$/.test(fm.name)) {
          ok(`name: "${fm.name}" (valid kebab-case)`);
        } else {
          error(`name "${fm.name}" is not valid kebab-case`);
        }
      } else {
        error('name field is missing');
      }

      if (fm.description) {
        if (fm.description.length <= 120) {
          ok(`description: "${fm.description.substring(0, 60)}${fm.description.length > 60 ? '...' : ''}"`);
        } else {
          warn(`description is ${fm.description.length} chars, recommend ≤ 120`);
        }
      } else {
        error('description field is missing');
      }

      // Optional metadata.requires
      if (fm.metadata) {
        try {
          const meta = typeof fm.metadata === 'string' ? JSON.parse(fm.metadata) : fm.metadata;
          skillMeta._parsedMetadata = meta;
          ok('metadata: valid JSON');

          if (meta.primaryEnv && meta.requires && meta.requires.env) {
            if (meta.requires.env.includes(meta.primaryEnv)) {
              ok(`primaryEnv "${meta.primaryEnv}" is declared in requires.env`);
            } else {
              warn(`primaryEnv "${meta.primaryEnv}" is not listed in metadata.requires.env`);
            }
          }
        } catch (e) {
          error(`metadata is not valid JSON: ${e.message}`);
        }
      }

      // Check body has key sections
      const body = content.replace(/^---[\s\S]*?---\n/, '');
      const sections = ['触发', 'Trigger', '执行', 'Execution', '交付', 'Deliver'];
      const hasSections = sections.some(s => body.includes(s));
      if (hasSections) {
        ok('body contains expected sections');
      } else {
        warn('body may be missing sections (trigger, execution, delivery standard)');
      }
    }
  }

  // ── 3. Validate _meta.json ─────────────────────────────────────────────────
  console.log('\n_meta.json:');
  let metaJson = null;
  const metaPath = path.join(cwd, '_meta.json');

  if (fs.existsSync(metaPath)) {
    try {
      metaJson = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

      // slug
      if (metaJson.slug) {
        if (/^[a-z][a-z0-9-]*$/.test(metaJson.slug)) {
          ok(`slug: "${metaJson.slug}"`);
        } else {
          error(`slug "${metaJson.slug}" is not valid kebab-case`);
        }
      } else {
        error('slug field is missing');
      }

      // version (semver)
      if (metaJson.version) {
        if (/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(metaJson.version)) {
          ok(`version: "${metaJson.version}" (valid semver)`);
        } else {
          error(`version "${metaJson.version}" is not valid semver (MAJOR.MINOR.PATCH)`);
        }
      } else {
        error('version field is missing');
      }

      // requires.env
      if (metaJson.requires && metaJson.requires.env) {
        ok(`requires.env: [${metaJson.requires.env.join(', ')}]`);
      }

    } catch (e) {
      error(`_meta.json is not valid JSON: ${e.message}`);
    }
  }

  // ── 4. Cross-validate SKILL.md ↔ _meta.json ───────────────────────────────
  if (skillMeta && metaJson) {
    console.log('\nConsistency:');

    // slug matches name
    if (skillMeta.name && metaJson.slug && skillMeta.name === metaJson.slug) {
      ok('SKILL.md name matches _meta.json slug');
    } else if (skillMeta.name && metaJson.slug) {
      warn(`SKILL.md name "${skillMeta.name}" differs from _meta.json slug "${metaJson.slug}"`);
    }

    // requires.env consistency
    const skillEnv = skillMeta._parsedMetadata?.requires?.env || [];
    const metaEnv = metaJson.requires?.env || [];
    const onlyInSkill = skillEnv.filter(e => !metaEnv.includes(e));
    const onlyInMeta = metaEnv.filter(e => !skillEnv.includes(e));

    if (onlyInSkill.length > 0) {
      warn(`env vars in SKILL.md but not _meta.json: ${onlyInSkill.join(', ')}`);
    }
    if (onlyInMeta.length > 0) {
      warn(`env vars in _meta.json but not SKILL.md: ${onlyInMeta.join(', ')}`);
    }
    if (onlyInSkill.length === 0 && onlyInMeta.length === 0) {
      ok('requires.env is consistent between SKILL.md and _meta.json');
    }
  }

  // ── 5. Check script permissions ────────────────────────────────────────────
  console.log('\nScripts:');
  if (fs.existsSync(scriptsDir)) {
    const scripts = fs.readdirSync(scriptsDir).filter(f => f.endsWith('.sh'));

    if (scripts.length === 0) {
      warn('No .sh scripts found in scripts/');
    }

    for (const script of scripts) {
      const scriptPath = path.join(scriptsDir, script);
      try {
        fs.accessSync(scriptPath, fs.constants.X_OK);
        ok(`scripts/${script}: executable`);
      } catch {
        error(`scripts/${script}: not executable (run: chmod +x scripts/${script})`);
      }

      // Check shebang
      const firstLine = fs.readFileSync(scriptPath, 'utf8').split('\n')[0];
      if (firstLine.startsWith('#!')) {
        ok(`scripts/${script}: has shebang`);
      } else {
        warn(`scripts/${script}: missing shebang line`);
      }
    }
  }

  // ── Summary ────────────────────────────────────────────────────────────────
  console.log(`\n${errors} error(s), ${warnings} warning(s)`);

  if (errors > 0) {
    console.error('\nLint failed. Fix errors before publishing.');
    process.exit(1);
  } else if (warnings > 0) {
    console.log('\nLint passed with warnings.');
  } else {
    console.log('\nLint passed.');
  }
}

module.exports = { lint };
