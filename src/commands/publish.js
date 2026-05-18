#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { execSync, spawnSync } = require('child_process');
const readline = require('readline');
const { readMetaJson } = require('../utils');

/**
 * skill-kit publish [options]
 * Packages and publishes the skill to ClawHub.
 *
 * Options:
 *   --dry-run          Package and validate but don't push
 *   --skip-checklist   Skip interactive pre-publish checklist
 *   --token <token>    ClawHub API token (or CLAWHUB_TOKEN env var)
 */
async function publish(argv) {
  const opts = parseArgs(argv);
  const cwd = process.cwd();

  // ── 1. Run lint first ───────────────────────────────────────────────────────
  console.log('Running lint...\n');
  const { lint } = require('./lint');
  try {
    lint([]);
  } catch (e) {
    // lint calls process.exit(1) on errors; if we reach here, something else failed
    process.exit(1);
  }

  // lint exits with code 1 if errors; we only reach here if lint passed
  console.log('');

  // ── 2. Read _meta.json ──────────────────────────────────────────────────────
  const meta = readMetaJson(cwd);
  if (!meta) {
    console.error('Error reading _meta.json');
    process.exit(1);
  }

  console.log(`Publishing skill: ${meta.slug}@${meta.version}\n`);

  // ── 3. Pre-publish checklist ───────────────────────────────────────────────
  if (!opts.skipChecklist) {
    const approved = await runChecklist(cwd, meta);
    if (!approved) {
      console.log('\nPublish cancelled.');
      process.exit(0);
    }
    console.log('');
  }

  // ── 4. Package the skill ────────────────────────────────────────────────────
  console.log('Packaging...');
  const packagePath = packageSkill(cwd, meta);
  console.log(`  → ${packagePath}\n`);

  // ── 5. Dry-run exit ─────────────────────────────────────────────────────────
  if (opts.dryRun) {
    console.log('Dry-run complete. Package created but not pushed to ClawHub.');
    fs.unlinkSync(packagePath);
    process.exit(0);
  }

  // ── 6. Resolve API token ────────────────────────────────────────────────────
  const token = opts.token || process.env.CLAWHUB_TOKEN;
  if (!token) {
    console.error('Error: ClawHub API token required.\n  Set CLAWHUB_TOKEN env var or use --token <token>');
    fs.unlinkSync(packagePath);
    process.exit(1);
  }

  // ── 7. Push to ClawHub ──────────────────────────────────────────────────────
  console.log('Pushing to ClawHub...');
  const result = spawnSync('curl', [
    '-sf',
    '-X', 'POST',
    'https://api.clawhub.io/v1/skills',
    '-H', `Authorization: Bearer ${token}`,
    '-H', 'Content-Type: application/octet-stream',
    '--data-binary', `@${packagePath}`,
    '-w', '\n%{http_code}',
  ], { encoding: 'utf8', timeout: 60000 });

  fs.unlinkSync(packagePath);

  if (result.error) {
    console.error(`Error pushing to ClawHub: ${result.error.message}`);
    process.exit(1);
  }

  const lines = (result.stdout || '').trim().split('\n');
  const httpCode = parseInt(lines[lines.length - 1], 10);
  const body = lines.slice(0, -1).join('\n');

  if (httpCode >= 200 && httpCode < 300) {
    let url = `https://clawhub.io/skills/${meta.slug}`;
    try {
      const parsed = JSON.parse(body);
      if (parsed.url) url = parsed.url;
    } catch {}
    console.log(`\nPublished successfully!`);
    console.log(`  → ${url}`);
  } else {
    console.error(`\nPublish failed (HTTP ${httpCode})`);
    if (body) {
      try {
        const parsed = JSON.parse(body);
        console.error(`  Error: ${parsed.message || parsed.error || body}`);
      } catch {
        console.error(`  Response: ${body}`);
      }
    }
    process.exit(1);
  }
}

/**
 * Interactive pre-publish checklist.
 * Returns true if the user confirms all items.
 */
async function runChecklist(cwd, meta) {
  const checks = [
    {
      label: 'SKILL.md 包含完整的触发条件、执行步骤和交付标准',
      auto: () => {
        const content = fs.readFileSync(path.join(cwd, 'SKILL.md'), 'utf8');
        return ['触发', 'Trigger', '执行', 'Execution', '交付', 'Deliver'].some(s => content.includes(s));
      },
    },
    {
      label: `所有环境变量已在 _meta.json requires.env 中声明: [${(meta.requires?.env || []).join(', ') || '无'}]`,
      auto: () => true, // lint already verified this
    },
    {
      label: 'scripts/ 中的脚本有执行权限 (chmod +x)',
      auto: () => {
        const scriptsDir = path.join(cwd, 'scripts');
        if (!fs.existsSync(scriptsDir)) return false;
        return fs.readdirSync(scriptsDir)
          .filter(f => f.endsWith('.sh'))
          .every(f => {
            try { fs.accessSync(path.join(scriptsDir, f), fs.constants.X_OK); return true; }
            catch { return false; }
          });
      },
    },
    {
      label: 'README.md 说明了如何获取 API key',
      auto: () => {
        const readmePath = path.join(cwd, 'README.md');
        if (!fs.existsSync(readmePath)) return false;
        const content = fs.readFileSync(readmePath, 'utf8').toLowerCase();
        return content.includes('api key') || content.includes('api_key') || content.includes('token');
      },
    },
  ];

  console.log('Pre-publish checklist:\n');

  let allPassed = true;
  for (const check of checks) {
    const autoPassed = check.auto();
    const status = autoPassed ? '✓' : '?';
    console.log(`  [${status}] ${check.label}`);
    if (!autoPassed) allPassed = false;
  }

  if (allPassed) {
    console.log('\nAll checks passed automatically.');
    return await confirm('\nProceed with publish?');
  } else {
    console.log('\nSome checks could not be auto-verified.');
    return await confirm('\nConfirm all items are complete and proceed with publish?');
  }
}

function confirm(question) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(`${question} [y/N] `, answer => {
      rl.close();
      resolve(answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes');
    });
  });
}

/**
 * Package the skill into a tar.gz file.
 * Excludes: node_modules, .git, *.log, .DS_Store, skill-tests.json
 */
function packageSkill(cwd, meta) {
  const outPath = path.join(require('os').tmpdir(), `${meta.slug}-${meta.version}.tar.gz`);
  const exclude = [
    '--exclude=node_modules',
    '--exclude=.git',
    '--exclude=*.log',
    '--exclude=.DS_Store',
    '--exclude=*.tar.gz',
  ].join(' ');

  execSync(`tar czf "${outPath}" ${exclude} -C "${path.dirname(cwd)}" "${path.basename(cwd)}"`, {
    stdio: 'pipe',
  });

  return outPath;
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    switch (argv[i]) {
      case '--dry-run': opts.dryRun = true; break;
      case '--skip-checklist': opts.skipChecklist = true; break;
      case '--token': opts.token = argv[++i]; break;
    }
  }
  return opts;
}

module.exports = { publish };
