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
