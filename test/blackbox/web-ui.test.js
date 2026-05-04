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

  test('GET /favicon.ico serves static file or falls back to index.html', async () => {
    // favicon.ico may not exist, but request should not 404 at the app level
    const res = await request(app).get('/favicon.ico');
    // Either serves the file or falls back to index.html
    expect(res.status).toBe(200);
  });
});
