import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { queryHistory } from './history.js';
import { exportAsCurl } from './export-curl.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.dirname(__dirname);
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');

/**
 * Build Express app with all API routes.
 */
export function buildApp(historyDir) {
  const app = express();
  app.use(express.json());

  // GET /api/requests — list with filters
  app.get('/api/requests', (req, res) => {
    const filters = {};
    if (req.query.name) filters.name = req.query.name;
    if (req.query.url) filters.url = req.query.url;
    if (req.query.chain) filters.chain = req.query.chain;
    if (req.query.status) filters.status = req.query.status;
    if (req.query.limit) filters.limit = parseInt(req.query.limit, 10);
    if (req.query.offset) filters.offset = parseInt(req.query.offset, 10);
    const result = queryHistory(historyDir, filters);
    res.json(result);
  });

  // GET /api/requests/:id — full detail
  app.get('/api/requests/:id', (req, res) => {
    const files = fs.readdirSync(historyDir).filter(f => f.endsWith('.json'));
    for (const file of files) {
      const content = JSON.parse(fs.readFileSync(path.join(historyDir, file), 'utf8'));
      if (content.id === req.params.id) {
        return res.json(content);
      }
    }
    res.status(404).json({ error: 'Not found' });
  });

  // GET /api/chains/:chainId — all requests in chain
  app.get('/api/chains/:chainId', (req, res) => {
    const result = queryHistory(historyDir, { chain: req.params.chainId });
    res.json(result);
  });

  // POST /api/export/curl/:id — returns curl command
  app.post('/api/export/curl/:id', (req, res) => {
    const files = fs.readdirSync(historyDir).filter(f => f.endsWith('.json'));
    for (const file of files) {
      const content = JSON.parse(fs.readFileSync(path.join(historyDir, file), 'utf8'));
      if (content.id === req.params.id) {
        return res.json({ curl: exportAsCurl(content) });
      }
    }
    res.status(404).json({ error: 'Not found' });
  });

  // Serve static UI
  app.use(express.static(PUBLIC_DIR));

  // SPA routing fallback - serve index.html for unmatched routes
  app.use((req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  return app;
}

/**
 * Start the web server.
 */
export function startServer(historyDir, port = 8080) {
  const app = buildApp(historyDir);
  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      resolve(server);
    });
  });
}
