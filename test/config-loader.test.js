import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { loadConfig } from '../src/config-loader.js';
import { interpolate } from '../src/interpolate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('config-loader', () => {
  test('loads .aurl.js from current directory', () => {
    const dir = path.join(__dirname, 'fixtures', 'simple-project');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: { baseUrl: 'https://api.example.com' },
  requests: {}
};
    `);

    const config = loadConfig(dir);
    expect(config.env.baseUrl).toBe('https://api.example.com');
  });

  test('returns empty env and requests when no .aurl.js found', () => {
    const dir = path.join(__dirname, 'fixtures', 'empty-project');
    fs.mkdirSync(dir, { recursive: true });

    const config = loadConfig(dir);
    expect(config.env).toEqual({});
    expect(config.requests).toEqual({});
  });
});

describe('interpolate', () => {
  const env = { baseUrl: 'https://api.example.com', token: 'abc123' };

  test('replaces {{variable}} in string with env value', () => {
    expect(interpolate('{{baseUrl}}/users', env, {})).toBe('https://api.example.com/users');
  });

  test('replaces multiple {{variable}} occurrences', () => {
    expect(interpolate('{{baseUrl}}/{{baseUrl}}/foo', env, {})).toBe('https://api.example.com/https://api.example.com/foo');
  });

  test('throws error for missing env variable', () => {
    expect(() => interpolate('{{missing}}', env, {})).toThrow('Missing env variable: missing');
  });

  test('CLI flags override env values', () => {
    const flags = { token: 'xyz789' };
    expect(interpolate('{{token}}', env, flags)).toBe('xyz789');
  });

  test('process.env as fallback', () => {
    process.env.TEST_VAR = 'from-env';
    expect(interpolate('{{TEST_VAR}}', {}, {})).toBe('from-env');
    delete process.env.TEST_VAR;
  });
});
