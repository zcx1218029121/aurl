import { parseFlags, injectParams, parseHeaders } from './flags.js';
import { loadConfig } from './config-loader.js';
import { interpolate } from './interpolate.js';

/**
 * Resolve a request from CLI argv.
 * Returns { request, config } where request is { url, method, headers, body }
 * and config is the loaded .aurl.js config.
 */
export function resolveRequest(argv) {
  const urlArg = argv.find(
    (a) =>
      a.startsWith('http://') ||
      a.startsWith('https://') ||
      (a.includes('{{') && a.includes('}}'))
  );

  const config = loadConfig(process.cwd());
  const env = { ...config.env, ...process.env };
  const flags = parseFlags(argv);

  if (urlArg) {
    // Direct URL mode
    const method = flags['X'] || 'GET';
    const body = flags['d'] || null;
    const headers = flags['H'] ? parseHeaders(flags['H']) : {};
    const chain = flags['chain'] || null;
    const assert = !!flags['assert'];

    let finalUrl = interpolate(urlArg, env, flags);
    finalUrl = injectParams(finalUrl, flags, ['H', 'd', 'X', 'chain', 'assert']);

    return {
      request: { url: finalUrl, method, headers, body, chain, assert },
      config,
    };
  }

  // Named request mode
  const name = argv[2];
  if (!name) {
    throw new Error('Usage: aurl <url|requestName> [-X=METHOD] [-H "K: V"] [-d BODY] [--key=value...]');
  }

  const named = config.requests[name];
  if (!named) {
    throw new Error(`Request not found: ${name}`);
  }

  const method = named.method || 'GET';
  const headers = named.headers || {};
  const body = named.body ? JSON.stringify(named.body) : null;
  const chain = flags['chain'] || null;
  const assert = !!flags['assert'];

  let url = interpolate(named.url, env, flags);
  url = injectParams(url, flags, ['H', 'd', 'X', 'chain', 'assert']);

  return {
    request: { url, method, headers, body, chain, assert },
    config,
  };
}
