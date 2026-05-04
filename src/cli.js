#!/usr/bin/env node
import { fileURLToPath } from 'url';
import path from 'path';
import { resolveRequest } from './resolve-request.js';
import { executeRequest } from './executor.js';
import { writeHistory } from './history.js';
import { runBeforeHook, runAfterHook } from './hook-engine.js';

const CLI_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.dirname(CLI_DIR);
const HISTORY_DIR = process.env.AURL_HISTORY_DIR || path.join(PROJECT_ROOT, '.aurl', 'history');

/**
 * Route to the appropriate command handler based on argv.
 */
export function routeCommand(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    return runHelp();
  }
  if (argv.includes('--history')) {
    return runHistoryCommand(argv);
  }
  if (argv.includes('--serve')) {
    return runServeCommand(argv);
  }
  return runExecuteCommand(argv);
}

function runHelp() {
  console.log(`Usage: aurl <url|requestName> [options]
       aurl --history [options]
       aurl --serve [port]

Options:
  -X=METHOD   HTTP method (GET, POST, PUT, DELETE, PATCH)
  -H "K: V"   Add header
  -d BODY     Request body
  --key=value Inject {key} placeholder
  --chain=X   Group request in chain X
  --assert    Show assertion details on failure

History filters:
  --name=X     Filter by request name (exact)
  --url=X      Filter by URL (substring match)
  --chain=X    Filter by chain ID
  --filter=status:error   Show failed requests only

Examples:
  aurl https://api.example.com/users/{id} --id=123
  aurl userlogin --username=admin --password=secret
  aurl --history --name=userlogin
  aurl --history --filter=status:error
  aurl --serve`);
  process.exit(0);
}

async function runHistoryCommand(argv) {
  const { queryHistory } = await import('./history.js');
  const { parseFlags } = await import('./flags.js');

  const flags = parseFlags(argv);
  const filters = {};

  if (flags['name']) filters.name = flags['name'];
  if (flags['url']) filters.url = flags['url'];
  if (flags['chain']) filters.chain = flags['chain'];
  if (flags['filter']) {
    filters.status = flags['filter'].replace('status:', '');
  }

  const { records, total } = queryHistory(HISTORY_DIR, filters);

  if (records.length === 0) {
    console.log('No requests found.');
    return;
  }

  // Print as table
  console.log('ID         NAME    CHAIN    METHOD  STATUS  SUCCESS  DURATION  TIMESTAMP');
  console.log('-'.repeat(90));
  for (const r of records) {
    console.log(
      `${(r.id || '').slice(0, 9).padEnd(10)}` +
      `${(r.name || '-').padEnd(8)}` +
      `${(r.chain || '-').padEnd(10)}` +
      `${(r.method || 'GET').padEnd(8)}` +
      `${String(r.status || '').padEnd(8)}` +
      `${String(r.success).padEnd(9)}` +
      `${String(r.duration + 'ms').padEnd(11)}` +
      `${r.timestamp || ''}`
    );
  }
}

async function runServeCommand(argv) {
  const { parseFlags } = await import('./flags.js');
  const { startServer } = await import('./web-server.js');

  const flags = parseFlags(argv);
  const port = parseInt(flags['port'] || process.env.PORT || '8080', 10);

  console.log(`aurl web UI starting on http://localhost:${port}`);
  await startServer(HISTORY_DIR, port);
}

async function runExecuteCommand(argv) {
  let resolved;
  try {
    resolved = resolveRequest(argv);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }

  const { request, config } = resolved;

  // Run before hook
  const reqAfterHook = runBeforeHook(config, { ...request });

  const startTime = Date.now();

  try {
    const res = await executeRequest(reqAfterHook);
    process.stdout.write(res.body);

    // Run after hook to determine success
    const { success } = runAfterHook(config, {
      status: res.status,
      headers: res.headers,
      body: res.body,
    });
    const duration = Date.now() - startTime;

    // If --assert flag is set and after hook returned false, print descriptive error
    if (reqAfterHook.assert && !success) {
      console.error(`Assertion failed: after hook returned false for status ${res.status}`);
    }

    writeHistory(HISTORY_DIR, {
      url: reqAfterHook.url,
      method: reqAfterHook.method,
      status: res.status,
      success,
      duration,
      request: { headers: reqAfterHook.headers, body: reqAfterHook.body },
      response: { headers: res.headers, body: res.body },
      chain: reqAfterHook.chain,
    });

    process.exit(success ? 0 : 1);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}

async function main() {
  await routeCommand(process.argv);
}

main();
