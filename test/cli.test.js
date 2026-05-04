import { spawn } from 'child_process';
import http from 'http';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AURL_CLI = path.join(__dirname, '../src/cli.js');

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

describe('aurl CLI', () => {
  let server;
  let baseUrl;

  afterEach(() => {
    if (server) server.close();
  });

  test('sends GET request and pipes response body to stdout', async () => {
    server = await createTestServer('{"ok":true}');
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;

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

  test('replaces {placeholder} in URL with CLI flag value', async () => {
    server = await createTestServer((req) => JSON.stringify({ path: req.url }));
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;

    const stdout = [];

    const child = spawn('node', [AURL_CLI, `${baseUrl}/users/{id}`, '--id=123'], {
      cwd: __dirname,
    });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const response = JSON.parse(stdout.join(''));
    expect(response.path).toBe('/users/123');
  });

  test('adds headers with -H flag', async () => {
    server = await createTestServer((req) => JSON.stringify({ authorization: req.headers.authorization }));
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;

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

  test('sends POST with -X POST and -d body', async () => {
    server = await createTestServer((req) => JSON.stringify({ method: req.method }));
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;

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

  test('exits non-zero on HTTP error status', async () => {
    server = await createTestServer('{"error":"内部错误"}', 500);
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;

    const child = spawn('node', [AURL_CLI, `${baseUrl}/test`], { cwd: __dirname });

    await new Promise((resolve) => child.on('close', resolve));

    expect(child.exitCode).not.toBe(0);
  });
});
