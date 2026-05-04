import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { queryHistory, writeHistory } from '../src/history.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HISTORY_DIR = path.join(__dirname, '.query-history-test');

function writeRecord(overrides = {}) {
  const record = {
    id: Math.random().toString(36).slice(2),
    name: null,
    chain: null,
    url: 'https://api.example.com/test',
    method: 'GET',
    status: 200,
    success: true,
    duration: 100,
    timestamp: new Date().toISOString(),
    request: { headers: {}, body: null },
    response: { headers: {}, body: '{}' },
    ...overrides,
  };
  const filename = `${record.timestamp}-${record.id}.json`;
  fs.writeFileSync(path.join(HISTORY_DIR, filename), JSON.stringify(record));
  return record;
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

describe('queryHistory', () => {
  test('returns { records, total } sorted by timestamp descending', () => {
    writeRecord({ timestamp: '2026-05-01T10:00:00.000Z', name: 'a' });
    writeRecord({ timestamp: '2026-05-03T10:00:00.000Z', name: 'c' });
    writeRecord({ timestamp: '2026-05-02T10:00:00.000Z', name: 'b' });

    const { records, total } = queryHistory(HISTORY_DIR);

    expect(records).toHaveLength(3);
    expect(total).toBe(3);
    expect(records[0].name).toBe('c');
    expect(records[1].name).toBe('b');
    expect(records[2].name).toBe('a');
  });

  test('filters by name (exact match)', () => {
    writeRecord({ name: 'userlogin' });
    writeRecord({ name: 'getUser' });
    writeRecord({ name: 'userlogin' });

    const { records, total } = queryHistory(HISTORY_DIR, { name: 'userlogin' });

    expect(records).toHaveLength(2);
    expect(total).toBe(3); // total is unfiltered count
    expect(records.every((r) => r.name === 'userlogin')).toBe(true);
  });

  test('filters by url (substring match)', () => {
    writeRecord({ url: 'https://api.example.com/users' });
    writeRecord({ url: 'https://api.example.com/login' });
    writeRecord({ url: 'https://other.com/users' });

    const { records, total } = queryHistory(HISTORY_DIR, { url: '/users' });

    expect(records).toHaveLength(2);
    expect(total).toBe(3);
    expect(records.every((r) => r.url.includes('/users'))).toBe(true);
  });

  test('filters by chain (exact match)', () => {
    writeRecord({ chain: 'session-001' });
    writeRecord({ chain: 'session-002' });
    writeRecord({ chain: 'session-001' });

    const { records, total } = queryHistory(HISTORY_DIR, { chain: 'session-001' });

    expect(records).toHaveLength(2);
    expect(total).toBe(3);
    expect(records.every((r) => r.chain === 'session-001')).toBe(true);
  });

  test('filters by status=error (success === false)', () => {
    writeRecord({ success: true, status: 200 });
    writeRecord({ success: false, status: 200 });
    writeRecord({ success: false, status: 500 });

    const { records, total } = queryHistory(HISTORY_DIR, { status: 'error' });

    expect(records).toHaveLength(2);
    expect(total).toBe(3);
    expect(records.every((r) => r.success === false)).toBe(true);
  });

  test('filters by status=ok (success === true)', () => {
    writeRecord({ success: true, status: 200 });
    writeRecord({ success: false, status: 500 });
    writeRecord({ success: true, status: 201 });

    const { records, total } = queryHistory(HISTORY_DIR, { status: 'ok' });

    expect(records).toHaveLength(2);
    expect(total).toBe(3);
    expect(records.every((r) => r.success === true)).toBe(true);
  });

  test('filters by time range', () => {
    writeRecord({ timestamp: '2026-05-01T10:00:00.000Z' });
    writeRecord({ timestamp: '2026-05-02T10:00:00.000Z' });
    writeRecord({ timestamp: '2026-05-03T10:00:00.000Z' });

    const { records, total } = queryHistory(HISTORY_DIR, {
      since: '2026-05-02T00:00:00.000Z',
      until: '2026-05-02T23:59:59.999Z',
    });

    expect(records).toHaveLength(1);
    expect(total).toBe(3);
    expect(records[0].timestamp).toBe('2026-05-02T10:00:00.000Z');
  });

  test('pagination with limit and offset', () => {
    for (let i = 0; i < 10; i++) {
      writeRecord({ timestamp: `2026-05-0${i % 3 + 1}T10:00:00.000Z`, name: `req-${i}` });
    }

    const { records: page1, total } = queryHistory(HISTORY_DIR, { limit: 3, offset: 0 });
    const { records: page2 } = queryHistory(HISTORY_DIR, { limit: 3, offset: 3 });
    const { records: page3 } = queryHistory(HISTORY_DIR, { limit: 3, offset: 6 });

    expect(page1).toHaveLength(3);
    expect(page2).toHaveLength(3);
    expect(page3).toHaveLength(3);
    expect(total).toBe(10);
    expect(page1[0].name).not.toBe(page2[0].name);
  });

  test('returns summaries without body', () => {
    writeRecord();

    const { records } = queryHistory(HISTORY_DIR);

    expect(records[0]).not.toHaveProperty('request');
    expect(records[0]).not.toHaveProperty('response');
    expect(records[0]).toHaveProperty('id');
    expect(records[0]).toHaveProperty('name');
    expect(records[0]).toHaveProperty('url');
    expect(records[0]).toHaveProperty('success');
  });

  test('returns { records: [], total: 0 } when history dir does not exist', () => {
    const { records, total } = queryHistory('/non/existent/path');
    expect(records).toEqual([]);
    expect(total).toBe(0);
  });
});
