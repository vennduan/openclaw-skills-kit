const fs = require('fs');
const path = require('path');

/**
 * Check if a skill directory is valid (has SKILL.md and _meta.json).
 * @param {string} cwd - Working directory to check
 * @returns {{ valid: boolean, SKILL.md: boolean, _meta.json: boolean }}
 */
function validateSkillDir(cwd) {
  const skillMdPath = path.join(cwd, 'SKILL.md');
  const metaPath = path.join(cwd, '_meta.json');

  const hasSkillMd = fs.existsSync(skillMdPath);
  const hasMetaJson = fs.existsSync(metaPath);

  return {
    valid: hasSkillMd && hasMetaJson,
    'SKILL.md': hasSkillMd,
    '_meta.json': hasMetaJson,
  };
}

/**
 * Read and parse _meta.json.
 * @param {string} cwd - Working directory
 * @returns {object | null} Parsed JSON or null if not found/invalid
 */
function readMetaJson(cwd) {
  const metaPath = path.join(cwd, '_meta.json');
  if (!fs.existsSync(metaPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Read skill-tests.json if present.
 * @param {string} cwd - Working directory
 * @returns {object | null} Parsed JSON or null if not found/invalid
 */
function readTestConfig(cwd) {
  const testPath = path.join(cwd, 'skill-tests.json');
  if (!fs.existsSync(testPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(testPath, 'utf8'));
  } catch {
    return null;
  }
}

module.exports = {
  validateSkillDir,
  readMetaJson,
  readTestConfig,
};
