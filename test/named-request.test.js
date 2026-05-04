import { spawn } from 'child_process';
import http from 'http';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { loadConfig } from '../src/config-loader.js';
import { interpolate } from '../src/interpolate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AURL_CLI = path.join(__dirname, '../src/cli.js');

function createTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const body = JSON.stringify({ path: req.url, method: req.method });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(body);
    });
    server.listen(0, () => resolve(server));
  });
}

describe('named request execution', () => {
  let server;
  let baseUrl;

  beforeEach(async () => {
    server = await createTestServer();
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;
  });

  afterEach(() => server.close());

  test('aurl userlogin uses named request from .aurl.js', async () => {
    const dir = path.join(__dirname, 'fixtures', 'named-project');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: { baseUrl: '${baseUrl}' },
  requests: {
    userlogin: {
      url: '{{baseUrl}}/login',
      method: 'POST'
    }
  }
};
    `);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, 'userlogin'], { cwd: dir });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const response = JSON.parse(stdout.join(''));
    expect(response.path).toBe('/login');
    expect(response.method).toBe('POST');
  });

  test('named request resolves {{variable}} from env', async () => {
    const dir = path.join(__dirname, 'fixtures', 'named-project2');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: { baseUrl: '${baseUrl}' },
  requests: {
    getUser: {
      url: '{{baseUrl}}/users/{id}',
      method: 'GET'
    }
  }
};
    `);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, 'getUser', '--id=456'], { cwd: dir });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const response = JSON.parse(stdout.join(''));
    expect(response.path).toBe('/users/456');
  });

  test('named request with --chain stores chain in history', async () => {
    const dir = path.join(__dirname, 'fixtures', 'named-project3');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: { baseUrl: '${baseUrl}' },
  requests: {
    userlogin: {
      url: '{{baseUrl}}/login',
      method: 'POST'
    }
  }
};
    `);

    const PROJECT_ROOT = path.join(__dirname, '..');
    const HISTORY_DIR = path.join(PROJECT_ROOT, '.aurl', 'history');

    const child = spawn('node', [AURL_CLI, 'userlogin', '--chain=session-001'], { cwd: dir });

    await new Promise((resolve) => child.on('close', resolve));

    const files = fs.readdirSync(HISTORY_DIR);
    const latestFile = files.sort().pop();
    const content = JSON.parse(fs.readFileSync(path.join(HISTORY_DIR, latestFile), 'utf8'));

    expect(content).toHaveProperty('chain', 'session-001');
  });
});
