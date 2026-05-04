import fs from 'fs';
import path from 'path';

const CONFIG_FILE = '.aurl.js';

export function findConfig(startDir) {
  let dir = startDir;
  while (true) {
    const configPath = path.join(dir, CONFIG_FILE);
    if (fs.existsSync(configPath)) return configPath;
    const parent = path.dirname(dir);
    if (parent === dir) break; // reached root
    dir = parent;
  }
  return null;
}

export function loadConfig(dir = process.cwd()) {
  const configPath = findConfig(dir);
  if (!configPath) {
    return { env: {}, hooks: {}, requests: {} };
  }

  const code = fs.readFileSync(configPath, 'utf8');
  const m = { exports: {} };
  // eslint-disable-next-line no-new-func
  (new Function('module', 'exports', code))(m, m.exports);

  const raw = m.exports;

  return {
    env: raw.env || {},
    hooks: raw.hooks || {},
    requests: raw.requests || {},
  };
}
