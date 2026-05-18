#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

/**
 * skill-kit dev [options]
 * Watch mode: monitors skill files and re-runs lint on changes.
 *
 * Options:
 *   --no-lint       Disable auto-lint, only show change notifications
 *   --watch <glob>  Custom file pattern to watch (default: **\/*.{md,json,sh})
 */
function dev(argv) {
  const opts = parseArgs(argv);
  const cwd = process.cwd();

  // Validate we're in a skill directory
  if (!fs.existsSync(path.join(cwd, 'SKILL.md')) || !fs.existsSync(path.join(cwd, '_meta.json'))) {
    console.error('Error: not in a skill directory (SKILL.md and _meta.json required)');
    process.exit(1);
  }

  const { lint } = require('./lint');
  const meta = JSON.parse(fs.readFileSync(path.join(cwd, '_meta.json'), 'utf8'));

  console.log(`skill-kit dev — watching "${meta.slug}"`);
  console.log('Press Ctrl+C to stop.\n');

  // Run lint immediately on start
  if (!opts.noLint) {
    runLintSafe(cwd);
    console.log('\nWatching for changes...\n');
  }

  // Determine files to watch
  const watchTargets = [
    path.join(cwd, 'SKILL.md'),
    path.join(cwd, '_meta.json'),
    path.join(cwd, 'README.md'),
    path.join(cwd, 'scripts'),
    path.join(cwd, 'references'),
  ].filter(p => fs.existsSync(p));

  // Use fs.watch for recursive monitoring
  const watchers = [];
  let debounceTimer = null;

  const onChange = (eventType, filename) => {
    // Ignore editor temp files and OS artifacts
    if (!filename || filename.endsWith('~') || filename.startsWith('.') || filename.endsWith('.swp')) {
      return;
    }

    // Debounce: wait 300ms after last change before re-linting
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const timestamp = new Date().toLocaleTimeString();
      console.log(`[${timestamp}] Changed: ${filename}`);
      if (!opts.noLint) {
        console.log('');
        runLintSafe(cwd);
        console.log('\nWatching for changes...\n');
      }
    }, 300);
  };

  for (const target of watchTargets) {
    const stat = fs.statSync(target);
    const recursive = stat.isDirectory();
    try {
      const w = fs.watch(target, { recursive }, (eventType, filename) => onChange(eventType, filename || path.basename(target)));
      watchers.push(w);
    } catch (e) {
      // fs.watch recursive not supported on all platforms; fall back to polling
      if (stat.isDirectory()) {
        startPollingDir(target, onChange);
      }
    }
  }

  // Keep process alive
  process.on('SIGINT', () => {
    console.log('\nStopping dev watcher.');
    watchers.forEach(w => w.close());
    process.exit(0);
  });
}

function runLintSafe(cwd) {
  // Spawn lint as subprocess so its process.exit doesn't kill dev
  const result = spawnSync(process.execPath, [__filename, 'lint'], {
    cwd,
    stdio: 'inherit',
    env: process.env,
  });
  // result.status is lint's exit code (0 = pass, 1 = errors)
}

/**
 * Simple polling fallback for platforms where fs.watch doesn't support recursive.
 */
function startPollingDir(dir, onChange) {
  const mtimes = new Map();

  const scan = () => {
    try {
      const entries = fs.readdirSync(dir);
      for (const entry of entries) {
        const fullPath = path.join(dir, entry);
        const stat = fs.statSync(fullPath);
        const prev = mtimes.get(fullPath);
        if (!prev || stat.mtimeMs !== prev) {
          mtimes.set(fullPath, stat.mtimeMs);
          if (prev) onChange('change', entry);
        }
      }
    } catch {}
  };

  scan(); // initialize
  setInterval(scan, 1000);
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    switch (argv[i]) {
      case '--no-lint': opts.noLint = true; break;
      case '--watch': opts.watch = argv[++i]; break;
    }
  }
  return opts;
}

module.exports = { dev };
