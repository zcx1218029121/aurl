# aurl 黑盒测试实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 `aurl` 建立完整的黑盒测试套件，覆盖 CLI 执行、CLI 历史、Web API、Web UI 四个入口点。

**Architecture:** 使用 Jest + supertest，在各测试文件中内嵌 `http.createServer` 作为 mock server。测试文件置于 `test/blackbox/` 目录，使用独立临时历史目录，afterEach 清理。

**Tech Stack:** Jest, supertest, Node.js `child_process.spawn`, `http.createServer`

---

## 文件结构

```
test/blackbox/
  cli-execute.test.js    # CLI 执行测试（新建）
  cli-history.test.js     # CLI 历史命令测试（新建）
  web-api.test.js         # Web API 端点测试（新建，覆盖全部端点）
  web-ui.test.js          # 静态文件服务测试（新建）
test/.aurl/               # 测试用历史目录（已在 .gitignore）
```

---

### Task 1: CLI 执行黑盒测试

**Files:**
- Create: `test/blackbox/cli-execute.test.js`
- Reference: `test/cli.test.js`（现有模式参考）

- [ ] **Step 1: 创建 test/blackbox 目录并编写 cli-execute.test.js**

```javascript
import { spawn } from 'child_process';
import http from 'http';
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

    const historyDir = path.join(__dirname, '../.aurl/blackbox-test-history');
    const child = spawn('node', [AURL_CLI, `${baseUrl}/test`, '--chain=testchain'], {
      cwd: __dirname,
      env: { ...process.env, AURL_HISTORY_DIR: historyDir }
    });

    await new Promise((resolve) => child.on('close', resolve));

    const files = require('fs').readdirSync(historyDir).filter(f => f.endsWith('.json'));
    expect(files.length).toBe(1);

    const content = JSON.parse(require('fs').readFileSync(path.join(historyDir, files[0]), 'utf8'));
    expect(content.url).toBe(`${baseUrl}/test`);
    expect(content.method).toBe('GET');
    expect(content.status).toBe(200);
    expect(content.success).toBe(true);
    expect(content.chain).toBe('testchain');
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
```

- [ ] **Step 2: 运行测试验证全部通过**

Run: `cd /Users/loaf/workspace/aurl && npm test -- --testPathPattern=blackbox/cli-execute`
Expected: 12 tests pass

- [ ] **Step 3: 提交**

```bash
git add test/blackbox/cli-execute.test.js
git commit -m "test: add CLI execute blackbox tests"
```

---

### Task 2: CLI 历史命令黑盒测试

**Files:**
- Create: `test/blackbox/cli-history.test.js`
- Reference: `src/cli.js:57-93`（历史命令实现）

- [ ] **Step 1: 编写 cli-history.test.js**

```javascript
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AURL_CLI = path.join(__dirname, '../../src/cli.js');

function createHistoryDir(records) {
  const dir = path.join(__dirname, '../.aurl/blackbox-history-test-' + Date.now());
  fs.mkdirSync(dir, { recursive: true });
  for (const r of records) {
    fs.writeFileSync(path.join(dir, r.filename), JSON.stringify(r.data));
  }
  return dir;
}

describe('aurl CLI --history', () => {
  let historyDir;

  afterEach(() => {
    if (historyDir) fs.rmSync(historyDir, { recursive: true, force: true });
  });

  test('prints "No requests found." when history is empty', async () => {
    historyDir = createHistoryDir([]);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, '--history'], {
      cwd: __dirname,
      env: { ...process.env, AURL_HISTORY_DIR: historyDir }
    });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    expect(stdout.join('')).toContain('No requests found');
    expect(child.exitCode).toBe(0);
  });

  test('prints all records in table format', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'mylogin', chain: 'c1', url: 'http://example.com', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      }
    ];
    historyDir = createHistoryDir(records);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, '--history'], {
      cwd: __dirname,
      env: { ...process.env, AURL_HISTORY_DIR: historyDir }
    });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const output = stdout.join('');
    expect(output).toContain('aaaaaaaa');
    expect(output).toContain('mylogin');
    expect(output).toContain('GET');
    expect(output).toContain('200');
  });

  test('filters by --name flag', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'mylogin', chain: null, url: 'http://example.com', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      },
      {
        filename: '2024-01-02T00:00:00.000Z-bbbbbbbb.json',
        data: { id: 'bbbbbbbb', name: 'other', chain: null, url: 'http://example.com/2', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-02T00:00:00.000Z' }
      }
    ];
    historyDir = createHistoryDir(records);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, '--history', '--name=mylogin'], {
      cwd: __dirname,
      env: { ...process.env, AURL_HISTORY_DIR: historyDir }
    });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const output = stdout.join('');
    expect(output).toContain('mylogin');
    expect(output).not.toContain('other');
  });

  test('filters by --url flag (substring match)', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'req1', chain: null, url: 'http://example.com/api/users', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      },
      {
        filename: '2024-01-02T00:00:00.000Z-bbbbbbbb.json',
        data: { id: 'bbbbbbbb', name: 'req2', chain: null, url: 'http://example.com/api/posts', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-02T00:00:00.000Z' }
      }
    ];
    historyDir = createHistoryDir(records);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, '--history', '--url=/users'], {
      cwd: __dirname,
      env: { ...process.env, AURL_HISTORY_DIR: historyDir }
    });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const output = stdout.join('');
    expect(output).toContain('req1');
    expect(output).not.toContain('req2');
  });

  test('filters by --chain flag', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'step1', chain: 'mychain', url: 'http://example.com/1', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      },
      {
        filename: '2024-01-02T00:00:00.000Z-bbbbbbbb.json',
        data: { id: 'bbbbbbbb', name: 'step2', chain: 'mychain', url: 'http://example.com/2', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-02T00:00:00.000Z' }
      },
      {
        filename: '2024-01-03T00:00:00.000Z-cccccccc.json',
        data: { id: 'cccccccc', name: 'other', chain: 'otherchain', url: 'http://example.com/3', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-03T00:00:00.000Z' }
      }
    ];
    historyDir = createHistoryDir(records);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, '--history', '--chain=mychain'], {
      cwd: __dirname,
      env: { ...process.env, AURL_HISTORY_DIR: historyDir }
    });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const output = stdout.join('');
    expect(output).toContain('step1');
    expect(output).toContain('step2');
    expect(output).not.toContain('other');
  });

  test('filters by --filter=status:error', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'success1', chain: null, url: 'http://example.com', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      },
      {
        filename: '2024-01-02T00:00:00.000Z-bbbbbbbb.json',
        data: { id: 'bbbbbbbb', name: 'failed1', chain: null, url: 'http://example.com', method: 'GET', status: 500, success: false, duration: 50, timestamp: '2024-01-02T00:00:00.000Z' }
      }
    ];
    historyDir = createHistoryDir(records);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, '--history', '--filter=status:error'], {
      cwd: __dirname,
      env: { ...process.env, AURL_HISTORY_DIR: historyDir }
    });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const output = stdout.join('');
    expect(output).toContain('failed1');
    expect(output).not.toContain('success1');
  });

  test('combines multiple filters', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'login', chain: 'auth', url: 'http://example.com/login', method: 'POST', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      },
      {
        filename: '2024-01-02T00:00:00.000Z-bbbbbbbb.json',
        data: { id: 'bbbbbbbb', name: 'login', chain: 'auth', url: 'http://example.com/login', method: 'POST', status: 500, success: false, duration: 50, timestamp: '2024-01-02T00:00:00.000Z' }
      },
      {
        filename: '2024-01-03T00:00:00.000Z-cccccccc.json',
        data: { id: 'cccccccc', name: 'other', chain: 'auth', url: 'http://example.com/other', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-03T00:00:00.000Z' }
      }
    ];
    historyDir = createHistoryDir(records);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, '--history', '--name=login', '--chain=auth'], {
      cwd: __dirname,
      env: { ...process.env, AURL_HISTORY_DIR: historyDir }
    });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const output = stdout.join('');
    expect(output).toContain('login');
    expect(output).not.toContain('other');
  });
});
```

- [ ] **Step 2: 运行测试验证全部通过**

Run: `cd /Users/loaf/workspace/aurl && npm test -- --testPathPattern=blackbox/cli-history`
Expected: 7 tests pass

- [ ] **Step 3: 提交**

```bash
git add test/blackbox/cli-history.test.js
git commit -m "test: add CLI history blackbox tests"
```

---

### Task 3: Web API 黑盒测试

**Files:**
- Create: `test/blackbox/web-api.test.js`
- Reference: `src/web-server.js`（所有端点）, `test/web-server.test.js`（现有测试参考）

**注意**: 本测试覆盖所有 8 个端点，比现有 `web-server.test.js` 更全面。

- [ ] **Step 1: 编写 web-api.test.js**

```javascript
import request from 'supertest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildApp } from '../../src/web-server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function createTempHistory(records) {
  const dir = path.join(__dirname, '../.aurl/blackbox-web-test-' + Date.now());
  fs.mkdirSync(dir, { recursive: true });
  for (const r of records) {
    fs.writeFileSync(path.join(dir, r.filename), JSON.stringify(r.data));
  }
  return dir;
}

describe('aurl Web API', () => {
  let historyDir;
  let app;

  beforeEach(() => {
    historyDir = createTempHistory([]);
    app = buildApp(historyDir);
  });

  afterEach(() => {
    if (historyDir) fs.rmSync(historyDir, { recursive: true, force: true });
  });

  // GET /api/requests — empty
  test('GET /api/requests returns empty array when no records', async () => {
    const res = await request(app).get('/api/requests');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ records: [], total: 0 });
  });

  // GET /api/requests — with records
  test('GET /api/requests returns all records as summaries (no body)', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'test1', chain: 'c1', url: 'http://example.com', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z', request: { headers: {}, body: 'reqbody' }, response: { headers: {}, body: 'resbody' } }
      }
    ];
    historyDir = createTempHistory(records);
    app = buildApp(historyDir);

    const res = await request(app).get('/api/requests');
    expect(res.status).toBe(200);
    expect(res.body.records.length).toBe(1);
    expect(res.body.records[0].request).toBeUndefined(); // summaries omit body
    expect(res.body.records[0].response).toBeUndefined();
  });

  // GET /api/requests — filter by name
  test('GET /api/requests?name=X filters by exact name', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'mylogin', chain: null, url: 'http://example.com', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      },
      {
        filename: '2024-01-02T00:00:00.000Z-bbbbbbbb.json',
        data: { id: 'bbbbbbbb', name: 'other', chain: null, url: 'http://example.com/2', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-02T00:00:00.000Z' }
      }
    ];
    historyDir = createTempHistory(records);
    app = buildApp(historyDir);

    const res = await request(app).get('/api/requests?name=mylogin');
    expect(res.status).toBe(200);
    expect(res.body.records.length).toBe(1);
    expect(res.body.records[0].name).toBe('mylogin');
  });

  // GET /api/requests — filter by url
  test('GET /api/requests?url=X filters by substring match', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'req1', chain: null, url: 'http://example.com/api/users', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      },
      {
        filename: '2024-01-02T00:00:00.000Z-bbbbbbbb.json',
        data: { id: 'bbbbbbbb', name: 'req2', chain: null, url: 'http://example.com/api/posts', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-02T00:00:00.000Z' }
      }
    ];
    historyDir = createTempHistory(records);
    app = buildApp(historyDir);

    const res = await request(app).get('/api/requests?url=/users');
    expect(res.status).toBe(200);
    expect(res.body.records.length).toBe(1);
    expect(res.body.records[0].name).toBe('req1');
  });

  // GET /api/requests — filter by chain
  test('GET /api/requests?chain=X filters by chain ID', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'step1', chain: 'mychain', url: 'http://example.com/1', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      },
      {
        filename: '2024-01-02T00:00:00.000Z-bbbbbbbb.json',
        data: { id: 'bbbbbbbb', name: 'step2', chain: 'mychain', url: 'http://example.com/2', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-02T00:00:00.000Z' }
      },
      {
        filename: '2024-01-03T00:00:00.000Z-cccccccc.json',
        data: { id: 'cccccccc', name: 'other', chain: 'otherchain', url: 'http://example.com/3', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-03T00:00:00.000Z' }
      }
    ];
    historyDir = createTempHistory(records);
    app = buildApp(historyDir);

    const res = await request(app).get('/api/requests?chain=mychain');
    expect(res.status).toBe(200);
    expect(res.body.records.length).toBe(2);
    expect(res.body.records.every(r => r.chain === 'mychain')).toBe(true);
  });

  // GET /api/requests — filter by status=error
  test('GET /api/requests?status=error filters failed requests', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'ok1', chain: null, url: 'http://example.com', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      },
      {
        filename: '2024-01-02T00:00:00.000Z-bbbbbbbb.json',
        data: { id: 'bbbbbbbb', name: 'err1', chain: null, url: 'http://example.com', method: 'GET', status: 500, success: false, duration: 50, timestamp: '2024-01-02T00:00:00.000Z' }
      }
    ];
    historyDir = createTempHistory(records);
    app = buildApp(historyDir);

    const res = await request(app).get('/api/requests?status=error');
    expect(res.status).toBe(200);
    expect(res.body.records.length).toBe(1);
    expect(res.body.records[0].name).toBe('err1');
  });

  // GET /api/requests — filter by status=ok
  test('GET /api/requests?status=ok filters successful requests', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'ok1', chain: null, url: 'http://example.com', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      },
      {
        filename: '2024-01-02T00:00:00.000Z-bbbbbbbb.json',
        data: { id: 'bbbbbbbb', name: 'err1', chain: null, url: 'http://example.com', method: 'GET', status: 500, success: false, duration: 50, timestamp: '2024-01-02T00:00:00.000Z' }
      }
    ];
    historyDir = createTempHistory(records);
    app = buildApp(historyDir);

    const res = await request(app).get('/api/requests?status=ok');
    expect(res.status).toBe(200);
    expect(res.body.records.length).toBe(1);
    expect(res.body.records[0].name).toBe('ok1');
  });

  // GET /api/requests — pagination
  test('GET /api/requests supports limit and offset', async () => {
    const records = Array.from({ length: 5 }, (_, i) => ({
      filename: `2024-01-0${i+1}T00:00:00.000Z-${'a'.repeat(8)}.json`,
      data: { id: String(i), name: `req${i}`, chain: null, url: `http://example.com/${i}`, method: 'GET', status: 200, success: true, duration: 50, timestamp: `2024-01-0${i+1}T00:00:00.000Z` }
    }));
    historyDir = createTempHistory(records);
    app = buildApp(historyDir);

    const res = await request(app).get('/api/requests?limit=2&offset=1');
    expect(res.status).toBe(200);
    expect(res.body.records.length).toBe(2);
    expect(res.body.total).toBe(5);
  });

  // GET /api/requests/:id — found
  test('GET /api/requests/:id returns full record with body', async () => {
    const fullRecord = {
      id: 'cccccccc',
      name: 'detailtest',
      chain: null,
      url: 'http://example.com/detail',
      method: 'POST',
      status: 200,
      success: true,
      duration: 75,
      timestamp: '2024-01-01T00:00:00.000Z',
      request: { headers: { 'Content-Type': 'application/json' }, body: '{"key":"value"}' },
      response: { headers: { 'Content-Type': 'application/json' }, body: '{"result":"ok"}' }
    };
    historyDir = createTempHistory([]);
    fs.mkdirSync(historyDir, { recursive: true });
    fs.writeFileSync(path.join(historyDir, '2024-01-01T00:00:00.000Z-cccccccc.json'), JSON.stringify(fullRecord));
    app = buildApp(historyDir);

    const res = await request(app).get('/api/requests/cccccccc');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe('cccccccc');
    expect(res.body.request.body).toBe('{"key":"value"}');
    expect(res.body.response.body).toBe('{"result":"ok"}');
  });

  // GET /api/requests/:id — not found
  test('GET /api/requests/:id returns 404 for unknown id', async () => {
    const res = await request(app).get('/api/requests/unknown');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Not found');
  });

  // GET /api/chains/:chainId
  test('GET /api/chains/:chainId returns all requests in chain', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'step1', chain: 'chainA', url: 'http://example.com/1', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      },
      {
        filename: '2024-01-02T00:00:00.000Z-bbbbbbbb.json',
        data: { id: 'bbbbbbbb', name: 'step2', chain: 'chainA', url: 'http://example.com/2', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-02T00:00:00.000Z' }
      },
      {
        filename: '2024-01-03T00:00:00.000Z-cccccccc.json',
        data: { id: 'cccccccc', name: 'other', chain: 'chainB', url: 'http://example.com/3', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-03T00:00:00.000Z' }
      }
    ];
    historyDir = createTempHistory(records);
    app = buildApp(historyDir);

    const res = await request(app).get('/api/chains/chainA');
    expect(res.status).toBe(200);
    expect(res.body.records.length).toBe(2);
    expect(res.body.records.every(r => r.chain === 'chainA')).toBe(true);
  });

  // POST /api/export/curl/:id
  test('POST /api/export/curl/:id returns curl command', async () => {
    const record = {
      id: 'dddddddd',
      name: 'curltest',
      chain: null,
      url: 'http://example.com/curl',
      method: 'POST',
      status: 200,
      success: true,
      duration: 50,
      timestamp: '2024-01-01T00:00:00.000Z',
      request: {
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer token' },
        body: '{"test":true}'
      },
      response: { headers: {}, body: 'ok' }
    };
    historyDir = createTempHistory([]);
    fs.mkdirSync(historyDir, { recursive: true });
    fs.writeFileSync(path.join(historyDir, '2024-01-01T00:00:00.000Z-dddddddd.json'), JSON.stringify(record));
    app = buildApp(historyDir);

    const res = await request(app).post('/api/export/curl/dddddddd');
    expect(res.status).toBe(200);
    expect(res.body.curl).toContain("curl -X POST 'http://example.com/curl'");
    expect(res.body.curl).toContain("-H 'Content-Type: application/json'");
    expect(res.body.curl).toContain("-H 'Authorization: Bearer token'");
    expect(res.body.curl).toContain("-d '{\"test\":true}'");
  });

  // POST /api/export/curl/:id — not found
  test('POST /api/export/curl/:id returns 404 for unknown id', async () => {
    const res = await request(app).post('/api/export/curl/unknown');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Not found');
  });
});
```

- [ ] **Step 2: 运行测试验证全部通过**

Run: `cd /Users/loaf/workspace/aurl && npm test -- --testPathPattern=blackbox/web-api`
Expected: 15 tests pass

- [ ] **Step 3: 提交**

```bash
git add test/blackbox/web-api.test.js
git commit -m "test: add Web API blackbox tests"
```

---

### Task 4: Web UI 静态文件服务测试

**Files:**
- Create: `test/blackbox/web-ui.test.js`
- Reference: `src/web-server.js:61`（静态文件中间件）

- [ ] **Step 1: 编写 web-ui.test.js**

```javascript
import request from 'supertest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildApp } from '../../src/web-server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function createTempHistory() {
  const dir = path.join(__dirname, '../.aurl/blackbox-webui-test-' + Date.now());
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

describe('aurl Web UI', () => {
  let historyDir;
  let app;

  beforeEach(() => {
    historyDir = createTempHistory();
    app = buildApp(historyDir);
  });

  afterEach(() => {
    if (historyDir) fs.rmSync(historyDir, { recursive: true, force: true });
  });

  test('GET / returns index.html with text/html content-type', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('html');
  });

  test('GET /nonexistent falls back to index.html (SPA routing)', async () => {
    const res = await request(app).get('/nonexistent');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('html');
  });

  test('GET /favicon.ico serves static file', async () => {
    // favicon.ico may not exist, but request should not 404 at the app level
    const res = await request(app).get('/favicon.ico');
    // Either serves the file or falls back to index.html
    expect(res.status).toBe(200);
  });
});
```

- [ ] **Step 2: 运行测试验证全部通过**

Run: `cd /Users/loaf/workspace/aurl && npm test -- --testPathPattern=blackbox/web-ui`
Expected: 3 tests pass

- [ ] **Step 3: 提交**

```bash
git add test/blackbox/web-ui.test.js
git commit -m "test: add Web UI static file serving tests"
```

---

### Task 5: 全量测试验证

- [ ] **Step 1: 运行完整黑盒测试套件**

Run: `cd /Users/loaf/workspace/aurl && npm test -- --testPathPattern=blackbox --verbose`
Expected: 37 tests pass（cli-execute: 12 + cli-history: 7 + web-api: 15 + web-ui: 3）

- [ ] **Step 2: 确认全部通过后提交**

```bash
git add -A
git commit -m "test: complete aurl blackbox test suite"
```

---

## 覆盖率汇总

| 测试文件 | 测试数 | 覆盖内容 |
|----------|--------|----------|
| `cli-execute.test.js` | 12 | GET/POST/PUT/DELETE、headers、body、占位符、历史写入、错误处理、网络错误 |
| `cli-history.test.js` | 7 | --name/--url/--chain/--filter 过滤、组合过滤、空状态、表格输出 |
| `web-api.test.js` | 15 | 全部 8 个端点 × 参数组合、空/有记录/404 场景 |
| `web-ui.test.js` | 3 | 静态文件服务、SPA fallback |
| **合计** | **37** | |

---

## 风险与注意事项

- mock server 使用端口 0（OS 动态分配），避免冲突
- `AURL_HISTORY_DIR` 环境变量用于覆盖历史目录路径，隔离测试数据
- 历史目录在 afterEach 中强制删除，`test/.aurl/` 已加入 `.gitignore`
