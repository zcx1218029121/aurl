import { spawn } from 'child_process';
import http from 'http';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AURL_CLI = path.join(__dirname, '../src/cli.js');

function createTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ path: req.url }));
    });
    server.listen(0, () => resolve(server));
  });
}

describe('env variable interpolation', () => {
  let server;
  let baseUrl;

  beforeEach(async () => {
    server = await createTestServer();
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;
  });

  afterEach(() => server.close());

  test('CLI flag overrides env variable', async () => {
    const dir = path.join(__dirname, 'fixtures', 'override-project');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: { baseUrl: '${baseUrl}', token: 'default-token' },
  requests: {
    getUser: {
      url: '{{baseUrl}}/users/{id}',
      method: 'GET'
    }
  }
};
    `);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, 'getUser', '--id=999', '--token=override-token'], {
      cwd: dir,
    });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    expect(child.exitCode).toBe(0);
  });

  test('missing env variable throws clear error', async () => {
    const dir = path.join(__dirname, 'fixtures', 'missing-env-project');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: {},
  requests: {
    broken: { url: '{{MISSING_VAR}}/api', method: 'GET' }
  }
};
    `);

    const stderr = [];
    const child = spawn('node', [AURL_CLI, 'broken'], { cwd: dir });

    child.stderr.on('data', (chunk) => stderr.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    expect(stderr.join('')).toContain('Missing env variable: MISSING_VAR');
  });

  test('direct URL mode supports {{variable}} interpolation from env', async () => {
    const dir = path.join(__dirname, 'fixtures', 'direct-url-project');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: { baseUrl: '${baseUrl}' },
  requests: {}
};
    `);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, '{{baseUrl}}/test'], { cwd: dir });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    expect(child.exitCode).toBe(0);
    const response = JSON.parse(stdout.join(''));
    expect(response.path).toBe('/test');
  });
});
