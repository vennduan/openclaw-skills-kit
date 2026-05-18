#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { validateSkillDir, readTestConfig } = require('../utils');

/**
 * skill-kit test [options]
 * Runs skill test cases, simulating agent script invocation and asserting
 * that expected protocol lines appear in stdout.
 *
 * Options:
 *   --dry-run   Inject DRY_RUN=1 into script env; no external API calls expected
 *   --script    Path to script to test (default: scripts/run.sh)
 *   --args      Space-separated arguments to pass to the script
 *   --expect    Comma-separated list of protocol line keys to assert (e.g. TASK_SUBMITTED,VIDEO_URL)
 *   --timeout   Max execution time in ms (default: 30000)
 */
function test(argv) {
  const opts = parseArgs(argv);
  const cwd = process.cwd();

  // Validate skill directory
  const skillDir = validateSkillDir(cwd);
  if (!skillDir.valid) {
    console.error('Error: not in a skill directory (SKILL.md and _meta.json required)');
    process.exit(1);
  }

  // Load test cases from skill-tests.json if present, or run a single ad-hoc test
  const testConfig = readTestConfig(cwd);
  let testCases;

  if (testConfig && testConfig.tests) {
    testCases = testConfig.tests;
    console.log(`Loaded ${testCases.length} test case(s) from skill-tests.json\n`);
  } else {
    // Ad-hoc single test from CLI args
    testCases = [{
      name: 'ad-hoc',
      script: opts.script || 'scripts/run.sh',
      args: opts.args || [],
      expect: opts.expect || [],
      dryRun: opts.dryRun || false,
    }];
    console.log('No skill-tests.json found, running ad-hoc test.\n');
  }

  let passed = 0;
  let failed = 0;

  for (const tc of testCases) {
    const result = runTestCase(tc, cwd, opts);
    if (result.passed) {
      console.log(`  ✓ ${tc.name}`);
      passed++;
    } else {
      console.log(`  ✗ ${tc.name}`);
      result.failures.forEach(f => console.log(`    - ${f}`));
      failed++;
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

function runTestCase(tc, cwd, globalOpts) {
  const scriptPath = path.join(cwd, tc.script || 'scripts/run.sh');

  if (!fs.existsSync(scriptPath)) {
    return { passed: false, failures: [`Script not found: ${scriptPath}`] };
  }

  // Build environment
  const env = { ...process.env };
  if (tc.dryRun || globalOpts.dryRun) {
    env.DRY_RUN = '1';
  }
  if (tc.env) {
    Object.assign(env, tc.env);
  }

  const args = Array.isArray(tc.args) ? tc.args : (tc.args || '').split(/\s+/).filter(Boolean);
  const timeout = tc.timeout || globalOpts.timeout || 30000;

  // Execute script
  const result = spawnSync('bash', [scriptPath, ...args], {
    env,
    cwd,
    timeout,
    encoding: 'utf8',
  });

  if (result.error) {
    if (result.error.code === 'ETIMEDOUT') {
      return { passed: false, failures: [`Script timed out after ${timeout}ms`] };
    }
    return { passed: false, failures: [`Script execution error: ${result.error.message}`] };
  }

  const stdout = result.stdout || '';
  const stderr = result.stderr || '';
  const exitCode = result.status;

  const failures = [];

  // Assert expected protocol lines
  const expectedKeys = Array.isArray(tc.expect) ? tc.expect : (tc.expect || '').split(',').filter(Boolean);
  for (const key of expectedKeys) {
    const pattern = new RegExp(`^${escapeRegex(key)}[=:]`, 'm');
    if (!pattern.test(stdout)) {
      failures.push(`Expected protocol line "${key}" not found in stdout`);
    }
  }

  // Assert no protocol lines in stderr (protocol contamination check)
  const protocolKeys = ['TASK_SUBMITTED', 'STATUS_UPDATE', 'VIDEO_URL', 'LOCAL_FILE', 'POLL_TIMEOUT'];
  for (const key of protocolKeys) {
    if (new RegExp(`^${key}[=:]`, 'm').test(stderr)) {
      failures.push(`Protocol line "${key}" found in stderr (must be stdout only)`);
    }
  }

  // Assert exit code
  const expectedExit = tc.exitCode !== undefined ? tc.exitCode : 0;
  if (exitCode !== expectedExit) {
    failures.push(`Expected exit code ${expectedExit}, got ${exitCode}`);
    if (stderr) {
      failures.push(`  stderr: ${stderr.trim().split('\n')[0]}`);
    }
  }

  // Assert forbidden stdout content
  if (tc.notExpect) {
    for (const key of tc.notExpect) {
      const pattern = new RegExp(`^${escapeRegex(key)}[=:]`, 'm');
      if (pattern.test(stdout)) {
        failures.push(`Protocol line "${key}" should NOT appear in stdout`);
      }
    }
  }

  return { passed: failures.length === 0, failures };
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    switch (argv[i]) {
      case '--dry-run': opts.dryRun = true; break;
      case '--script': opts.script = argv[++i]; break;
      case '--args': opts.args = argv[++i].split(/\s+/); break;
      case '--expect': opts.expect = argv[++i].split(','); break;
      case '--timeout': opts.timeout = parseInt(argv[++i], 10); break;
    }
  }
  return opts;
}

module.exports = { test };
