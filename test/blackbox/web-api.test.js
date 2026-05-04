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
