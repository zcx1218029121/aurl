import { spawn } from 'child_process';
import http from 'http';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AURL_CLI = path.join(__dirname, '../src/cli.js');
const PROJECT_ROOT = path.join(__dirname, '..');
const HISTORY_DIR = path.join(PROJECT_ROOT, '.aurl', 'history');

function createTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    server.listen(0, () => resolve(server));
  });
}

beforeAll(() => {
  fs.mkdirSync(HISTORY_DIR, { recursive: true });
});

afterAll(() => {
  fs.rmSync(HISTORY_DIR, { recursive: true });
});

beforeEach(() => {
  for (const f of fs.readdirSync(HISTORY_DIR)) {
    fs.unlinkSync(path.join(HISTORY_DIR, f));
  }
});

describe('aurl --history', () => {
  let server;
  let baseUrl;

  beforeEach(async () => {
    server = await createTestServer();
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;
  });

  afterEach(() => server.close());

  test('shows all requests in table format', async () => {
    // Create some history records
    const records = [
      { name: 'req1', chain: 'c1', url: `${baseUrl}/a`, method: 'GET', status: 200, success: true, duration: 100 },
      { name: 'req2', chain: 'c2', url: `${baseUrl}/b`, method: 'POST', status: 201, success: true, duration: 200 },
    ];
    for (const r of records) {
      const id = Math.random().toString(36).slice(2);
      const filename = `${new Date().toISOString()}-${id}.json`;
      fs.writeFileSync(
        path.join(HISTORY_DIR, filename),
        JSON.stringify({ id, name: r.name, chain: r.chain, url: r.url, method: r.method, status: r.status, success: r.success, duration: r.duration, timestamp: new Date().toISOString(), request: {}, response: {} })
      );
    }

    const stdout = [];
    const child = spawn('node', [AURL_CLI, '--history'], { cwd: PROJECT_ROOT });
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const output = stdout.join('');
    expect(output).toContain('req1');
    expect(output).toContain('req2');
    expect(output).toContain('ID');
    expect(output).toContain('NAME');
  });

  test('--name filters by exact name', async () => {
    const records = [
      { name: 'userlogin', chain: 'c1', url: `${baseUrl}/login`, method: 'POST', status: 200, success: true, duration: 100 },
      { name: 'getUser', chain: 'c2', url: `${baseUrl}/users`, method: 'GET', status: 200, success: true, duration: 50 },
    ];
    for (const r of records) {
      const id = Math.random().toString(36).slice(2);
      fs.writeFileSync(
        path.join(HISTORY_DIR, `${new Date().toISOString()}-${id}.json`),
        JSON.stringify({ id, name: r.name, chain: r.chain, url: r.url, method: r.method, status: r.status, success: r.success, duration: r.duration, timestamp: new Date().toISOString(), request: {}, response: {} })
      );
    }

    const stdout = [];
    const child = spawn('node', [AURL_CLI, '--history', '--name=userlogin'], { cwd: PROJECT_ROOT });
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const output = stdout.join('');
    expect(output).toContain('userlogin');
    expect(output).not.toContain('getUser');
  });

  test('--filter=status:error shows failed requests', async () => {
    const records = [
      { name: 'ok_req', url: `${baseUrl}/ok`, success: true, status: 200 },
      { name: 'fail_req', url: `${baseUrl}/fail`, success: false, status: 200 }, // hook returned false
    ];
    for (const r of records) {
      const id = Math.random().toString(36).slice(2);
      fs.writeFileSync(
        path.join(HISTORY_DIR, `${new Date().toISOString()}-${id}.json`),
        JSON.stringify({ id, name: r.name, chain: null, url: r.url, method: 'GET', status: r.status, success: r.success, duration: 50, timestamp: new Date().toISOString(), request: {}, response: {} })
      );
    }

    const stdout = [];
    const child = spawn('node', [AURL_CLI, '--history', '--filter=status:error'], { cwd: PROJECT_ROOT });
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const output = stdout.join('');
    expect(output).toContain('fail_req');
    expect(output).not.toContain('ok_req');
  });

  test('--help shows usage', async () => {
    const stdout = [];
    const child = spawn('node', [AURL_CLI, '--help']);
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const output = stdout.join('');
    expect(output).toContain('Usage:');
    expect(output).toContain('--history');
    expect(output).toContain('--name');
    expect(output).toContain('--filter');
  });

  test('--chain filters by chain ID', async () => {
    const records = [
      { name: 'req1', chain: 'session-001', url: `${baseUrl}/a`, method: 'GET', status: 200, success: true, duration: 100 },
      { name: 'req2', chain: 'session-002', url: `${baseUrl}/b`, method: 'POST', status: 201, success: true, duration: 200 },
      { name: 'req3', chain: 'session-001', url: `${baseUrl}/c`, method: 'GET', status: 200, success: true, duration: 150 },
    ];
    for (const r of records) {
      const id = Math.random().toString(36).slice(2);
      fs.writeFileSync(
        path.join(HISTORY_DIR, `${new Date().toISOString()}-${id}.json`),
        JSON.stringify({ id, name: r.name, chain: r.chain, url: r.url, method: r.method, status: r.status, success: r.success, duration: r.duration, timestamp: new Date().toISOString(), request: {}, response: {} })
      );
    }

    const stdout = [];
    const child = spawn('node', [AURL_CLI, '--history', '--chain=session-001'], { cwd: PROJECT_ROOT });
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const output = stdout.join('');
    expect(output).toContain('req1');
    expect(output).toContain('req3');
    expect(output).not.toContain('req2');
  });
});
