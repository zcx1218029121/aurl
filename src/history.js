import fs from 'fs';
import path from 'path';
import { nanoid } from 'nanoid';

/**
 * Ensure the history directory exists.
 */
export function ensureHistoryDir(historyDir) {
  fs.mkdirSync(historyDir, { recursive: true });
}

/**
 * Write a request record to a JSON history file.
 */
export function writeHistory(historyDir, { url, method, status, success, duration, request, response, name = null, chain = null }) {
  ensureHistoryDir(historyDir);
  const id = nanoid(8);
  const timestamp = new Date().toISOString();
  const filename = `${timestamp}-${id}.json`;
  const filepath = path.join(historyDir, filename);

  const record = {
    id,
    name,
    chain,
    url,
    method,
    status,
    success,
    duration,
    timestamp,
    request,
    response,
  };

  fs.writeFileSync(filepath, JSON.stringify(record, null, 2));
  return filepath;
}

/**
 * Query history records from the history directory.
 * @param historyDir - absolute path to the history directory
 * @param filters - { name?, url?, chain?, status?, since?, until?, limit?, offset? }
 * @returns array of record summaries (no request/response body)
 */
export function queryHistory(historyDir, filters = {}) {
  const {
    name,
    url,
    chain,
    status, // 'error' = success === false, 'ok' = success === true, undefined = all
    since,
    until,
    limit = 100,
    offset = 0,
  } = filters;

  if (!fs.existsSync(historyDir)) return { records: [], total: 0 };

  let records = fs.readdirSync(historyDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        const content = JSON.parse(fs.readFileSync(path.join(historyDir, f), 'utf8'));
        return content;
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  // Total is unfiltered count (before any filters)
  const total = records.length;

  // Filter by name (exact match)
  if (name !== undefined) {
    records = records.filter((r) => r.name === name);
  }

  // Filter by URL (substring match)
  if (url !== undefined) {
    records = records.filter((r) => r.url.includes(url));
  }

  // Filter by chain (exact match)
  if (chain !== undefined) {
    records = records.filter((r) => r.chain === chain);
  }

  // Filter by status
  if (status === 'error') {
    records = records.filter((r) => r.success === false);
  } else if (status === 'ok') {
    records = records.filter((r) => r.success === true);
  }

  // Filter by time range
  if (since !== undefined) {
    records = records.filter((r) => r.timestamp >= since);
  }
  if (until !== undefined) {
    records = records.filter((r) => r.timestamp <= until);
  }

  // Sort by timestamp descending (newest first)
  records.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  // Pagination
  records = records.slice(offset, offset + limit);

  // Return summaries (no body)
  const summaries = records.map((r) => ({
    id: r.id,
    name: r.name,
    chain: r.chain,
    url: r.url,
    method: r.method,
    status: r.status,
    success: r.success,
    duration: r.duration,
    timestamp: r.timestamp,
  }));

  return { records: summaries, total };
}
