import request from 'supertest';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { buildApp } from '../src/web-server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Helper to create a temp history dir with records
function createTempHistory(records) {
  const dir = path.join(__dirname, '.aurl', 'web-test-' + Date.now());
  fs.mkdirSync(dir, { recursive: true });
  for (const r of records) {
    fs.writeFileSync(path.join(dir, r.filename), JSON.stringify(r.data));
  }
  return dir;
}

describe('web-server', () => {
  let historyDir;
  let app;

  beforeEach(() => {
    historyDir = createTempHistory([]);
    app = buildApp(historyDir);
  });

  afterEach(() => {
    fs.rmSync(historyDir, { recursive: true, force: true });
  });

  test('GET /api/requests returns empty array when no records', async () => {
    const res = await request(app).get('/api/requests');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ records: [], total: 0 });
  });

  test('GET /api/requests returns records from history', async () => {
    const records = [
      {
        filename: '2024-01-01T00:00:00.000Z-aaaaaaaa.json',
        data: { id: 'aaaaaaaa', name: 'test1', chain: 'c1', url: 'http://example.com', method: 'GET', status: 200, success: true, duration: 50, timestamp: '2024-01-01T00:00:00.000Z' }
      },
      {
        filename: '2024-01-02T00:00:00.000Z-bbbbbbbb.json',
        data: { id: 'bbbbbbbb', name: 'test2', chain: 'c1', url: 'http://example.com/2', method: 'POST', status: 201, success: true, duration: 100, timestamp: '2024-01-02T00:00:00.000Z' }
      }
    ];
    fs.rmSync(historyDir, { recursive: true, force: true });
    fs.mkdirSync(historyDir, { recursive: true });
    for (const r of records) {
      fs.writeFileSync(path.join(historyDir, r.filename), JSON.stringify(r.data));
    }

    const res = await request(app).get('/api/requests');
    expect(res.status).toBe(200);
    expect(res.body.records.length).toBe(2);
    expect(res.body.total).toBe(2);
  });

  test('GET /api/requests filters by name', async () => {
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
    fs.rmSync(historyDir, { recursive: true, force: true });
    fs.mkdirSync(historyDir, { recursive: true });
    for (const r of records) {
      fs.writeFileSync(path.join(historyDir, r.filename), JSON.stringify(r.data));
    }

    const res = await request(app).get('/api/requests?name=mylogin');
    expect(res.status).toBe(200);
    expect(res.body.records.length).toBe(1);
    expect(res.body.records[0].name).toBe('mylogin');
  });

  test('GET /api/requests filters by chain', async () => {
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
    fs.rmSync(historyDir, { recursive: true, force: true });
    fs.mkdirSync(historyDir, { recursive: true });
    for (const r of records) {
      fs.writeFileSync(path.join(historyDir, r.filename), JSON.stringify(r.data));
    }

    const res = await request(app).get('/api/requests?chain=mychain');
    expect(res.status).toBe(200);
    expect(res.body.records.length).toBe(2);
    expect(res.body.records.every(r => r.chain === 'mychain')).toBe(true);
  });

  test('GET /api/requests/:id returns full detail with body', async () => {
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
    fs.writeFileSync(path.join(historyDir, '2024-01-01T00:00:00.000Z-cccccccc.json'), JSON.stringify(fullRecord));

    const res = await request(app).get('/api/requests/cccccccc');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe('cccccccc');
    expect(res.body.request.body).toBe('{"key":"value"}');
    expect(res.body.response.body).toBe('{"result":"ok"}');
  });

  test('GET /api/requests/:id returns 404 for unknown id', async () => {
    const res = await request(app).get('/api/requests/unknown');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Not found');
  });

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
    fs.rmSync(historyDir, { recursive: true, force: true });
    fs.mkdirSync(historyDir, { recursive: true });
    for (const r of records) {
      fs.writeFileSync(path.join(historyDir, r.filename), JSON.stringify(r.data));
    }

    const res = await request(app).get('/api/chains/chainA');
    expect(res.status).toBe(200);
    expect(res.body.records.length).toBe(2);
    expect(res.body.records.every(r => r.chain === 'chainA')).toBe(true);
  });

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
    fs.writeFileSync(path.join(historyDir, '2024-01-01T00:00:00.000Z-dddddddd.json'), JSON.stringify(record));

    const res = await request(app).post('/api/export/curl/dddddddd');
    expect(res.status).toBe(200);
    expect(res.body.curl).toContain("curl -X POST 'http://example.com/curl'");
    expect(res.body.curl).toContain("-H 'Content-Type: application/json'");
    expect(res.body.curl).toContain("-H 'Authorization: Bearer token'");
    expect(res.body.curl).toContain("-d '{\"test\":true}'");
  });

  test('POST /api/export/curl/:id returns 404 for unknown id', async () => {
    const res = await request(app).post('/api/export/curl/unknown');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Not found');
  });
});
