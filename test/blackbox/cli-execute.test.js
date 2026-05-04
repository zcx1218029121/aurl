import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AURL_CLI = path.join(__dirname, '../../src/cli.js');

function createTestServer(responseBody = '{"ok":true}', statusCode = 200) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const body = typeof responseBody === 'function'
        ? responseBody(req)
        : responseBody;
      res.writeHead(statusCode, { 'Content-Type': 'application/json' });
      res.end(body);
    });
    server.listen(0, () => resolve(server));
  });
}

describe('aurl CLI execute', () => {
  let server;
  let baseUrl;

  afterEach(() => {
    if (server) server.close();
  });

  test('sends GET request and pipes response body to stdout', async () => {
    server = await createTestServer('{"ok":true}');
    baseUrl = `http://localhost:${server.address().port}`;

    const stdout = [];
    const stderr = [];

    const child = spawn('node', [AURL_CLI, `${baseUrl}/test`], { cwd: __dirname });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    child.stderr.on('data', (chunk) => stderr.push(chunk));

    await new Promise((resolve) => child.on('close', resolve));

    expect(stdout.join('')).toBe('{"ok":true}');
    expect(stderr.join('')).toBe('');
    expect(child.exitCode).toBe(0);
  });

  test('sends POST request with -X=POST and -d body', async () => {
    server = await createTestServer((req) => JSON.stringify({ method: req.method }));
    baseUrl = `http://localhost:${server.address().port}`;

    const stdout = [];

    const child = spawn('node', [
      AURL_CLI,
      `${baseUrl}/test`,
      '-X=POST',
      '-d', '{"name":"test"}',
    ], { cwd: __dirname });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const response = JSON.parse(stdout.join(''));
    expect(response.method).toBe('POST');
  });

  test('sends PUT request', async () => {
    server = await createTestServer((req) => JSON.stringify({ method: req.method }));
    baseUrl = `http://localhost:${server.address().port}`;

    const stdout = [];

    const child = spawn('node', [
      AURL_CLI,
      `${baseUrl}/test`,
      '-X=PUT',
    ], { cwd: __dirname });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const response = JSON.parse(stdout.join(''));
    expect(response.method).toBe('PUT');
  });

  test('sends DELETE request', async () => {
    server = await createTestServer((req) => JSON.stringify({ method: req.method }));
    baseUrl = `http://localhost:${server.address().port}`;

    const stdout = [];

    const child = spawn('node', [
      AURL_CLI,
      `${baseUrl}/test`,
      '-X=DELETE',
    ], { cwd: __dirname });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const response = JSON.parse(stdout.join(''));
    expect(response.method).toBe('DELETE');
  });

  test('adds headers with -H flag', async () => {
    server = await createTestServer((req) => JSON.stringify({ authorization: req.headers.authorization }));
    baseUrl = `http://localhost:${server.address().port}`;

    const stdout = [];

    const child = spawn('node', [
      AURL_CLI,
      `${baseUrl}/test`,
      '-H', 'Authorization: Bearer secret',
    ], { cwd: __dirname });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const response = JSON.parse(stdout.join(''));
    expect(response.authorization).toBe('Bearer secret');
  });

  test('adds multiple headers with multiple -H flags', async () => {
    server = await createTestServer((req) => JSON.stringify({
      contentType: req.headers['content-type'],
      accept: req.headers['accept']
    }));
    baseUrl = `http://localhost:${server.address().port}`;

    const stdout = [];

    const child = spawn('node', [
      AURL_CLI,
      `${baseUrl}/test`,
      '-H', 'Content-Type: application/json',
      '-H', 'Accept: application/xml',
    ], { cwd: __dirname });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const response = JSON.parse(stdout.join(''));
    expect(response.contentType).toBe('application/json');
    expect(response.accept).toBe('application/xml');
  });

  test('replaces {placeholder} in URL with CLI flag value', async () => {
    server = await createTestServer((req) => JSON.stringify({ path: req.url }));
    baseUrl = `http://localhost:${server.address().port}`;

    const stdout = [];

    const child = spawn('node', [AURL_CLI, `${baseUrl}/users/{id}`, '--id=123'], {
      cwd: __dirname,
    });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const response = JSON.parse(stdout.join(''));
    expect(response.path).toBe('/users/123');
  });

  test('replaces multiple placeholders in URL', async () => {
    server = await createTestServer((req) => JSON.stringify({ path: req.url }));
    baseUrl = `http://localhost:${server.address().port}`;

    const stdout = [];

    const child = spawn('node', [
      AURL_CLI,
      `${baseUrl}/users/{userId}/posts/{postId}`,
      '--userId=user5',
      '--postId=99',
    ], { cwd: __dirname });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const response = JSON.parse(stdout.join(''));
    expect(response.path).toBe('/users/user5/posts/99');
  });

  test('writes history file with correct fields on success', async () => {
    server = await createTestServer('{"ok":true}', 200);
    baseUrl = `http://localhost:${server.address().port}`;

    // CLI writes to project root .aurl/history directory
    const projectRoot = path.join(__dirname, '../..');
    const historyDir = path.join(projectRoot, '.aurl', 'history');

    // Use unique chain ID to identify this test's history entry
    const uniqueChain = `blackbox-test-${Date.now()}`;
    const child = spawn('node', [AURL_CLI, `${baseUrl}/test`, `--chain=${uniqueChain}`], {
      cwd: projectRoot,
    });

    await new Promise((resolve) => child.on('close', resolve));

    const files = fs.readdirSync(historyDir).filter(f => f.endsWith('.json'));
    // Find the history file for our test by chain ID
    const testFile = files.find(f => {
      const content = JSON.parse(fs.readFileSync(path.join(historyDir, f), 'utf8'));
      return content.chain === uniqueChain;
    });

    expect(testFile).toBeDefined();
    const content = JSON.parse(fs.readFileSync(path.join(historyDir, testFile), 'utf8'));
    expect(content.url).toBe(`${baseUrl}/test`);
    expect(content.method).toBe('GET');
    expect(content.status).toBe(200);
    expect(content.success).toBe(true);
    expect(content.chain).toBe(uniqueChain);
    expect(content.duration).toBeGreaterThanOrEqual(0);
  });

  test('exits non-zero on HTTP 500 error', async () => {
    server = await createTestServer('{"error":"内部错误"}', 500);
    baseUrl = `http://localhost:${server.address().port}`;

    const child = spawn('node', [AURL_CLI, `${baseUrl}/test`], { cwd: __dirname });
    await new Promise((resolve) => child.on('close', resolve));

    expect(child.exitCode).not.toBe(0);
  });

  test('exits non-zero on HTTP 404 error', async () => {
    server = await createTestServer('{"error":"not found"}', 404);
    baseUrl = `http://localhost:${server.address().port}`;

    const child = spawn('node', [AURL_CLI, `${baseUrl}/test`], { cwd: __dirname });
    await new Promise((resolve) => child.on('close', resolve));

    expect(child.exitCode).not.toBe(0);
  });

  test('exits non-zero on connection refused', async () => {
    const child = spawn('node', [AURL_CLI, 'http://localhost:59999/test'], { cwd: __dirname });

    const stderr = [];
    child.stderr.on('data', (chunk) => stderr.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    expect(child.exitCode).not.toBe(0);
    expect(stderr.join('')).not.toBe('');
  });
});
