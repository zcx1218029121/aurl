import { spawn } from 'child_process';
import http from 'http';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AURL_CLI = path.join(__dirname, '../src/cli.js');
// HISTORY_DIR is computed in cli.js based on import.meta.url of src/cli.js
// It resolves to PROJECT_ROOT/.aurl/history where PROJECT_ROOT is the parent of src/
const PROJECT_ROOT = path.join(__dirname, '..');
const HISTORY_DIR = path.join(PROJECT_ROOT, '.aurl', 'history');
const TEST_HISTORY_DIR = path.join(__dirname, '.aurl', 'history');

async function createTestServer(body, statusCode = 200) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.writeHead(statusCode, { 'Content-Type': 'application/json' });
      res.end(body);
    });
    server.listen(0, () => resolve(server));
  });
}

describe('history', () => {
  let server;
  let baseUrl;

  beforeEach(async () => {
    if (fs.existsSync(HISTORY_DIR)) {
      for (const f of fs.readdirSync(HISTORY_DIR)) {
        fs.unlinkSync(path.join(HISTORY_DIR, f));
      }
    } else {
      fs.mkdirSync(HISTORY_DIR, { recursive: true });
    }
    server = await createTestServer(JSON.stringify({ ok: true }));
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;
  });

  afterEach(() => server.close());

  test('writes JSON history file on request', async () => {
    const child = spawn('node', [AURL_CLI, `${baseUrl}/test`], {
      cwd: __dirname,
    });

    await new Promise((resolve) => child.on('close', resolve));

    const files = fs.readdirSync(HISTORY_DIR);
    expect(files.length).toBeGreaterThan(0);

    const content = JSON.parse(fs.readFileSync(path.join(HISTORY_DIR, files[0]), 'utf8'));

    expect(content).toHaveProperty('id');
    expect(content).toHaveProperty('url', `${baseUrl}/test`);
    expect(content).toHaveProperty('method', 'GET');
    expect(content).toHaveProperty('status', 200);
    expect(content).toHaveProperty('success', true);
    expect(content).toHaveProperty('duration');
    expect(content).toHaveProperty('timestamp');
    expect(content).toHaveProperty('request');
    expect(content).toHaveProperty('response');
  });

  test('--chain=X stores chain in JSON history', async () => {
    const child = spawn('node', [AURL_CLI, `${baseUrl}/test`, '--chain=session-001'], {
      cwd: __dirname,
    });

    await new Promise((resolve) => child.on('close', resolve));

    const files = fs.readdirSync(HISTORY_DIR);
    expect(files.length).toBeGreaterThan(0);

    const content = JSON.parse(fs.readFileSync(path.join(HISTORY_DIR, files[0]), 'utf8'));

    expect(content).toHaveProperty('chain', 'session-001');
  });
});
