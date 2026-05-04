import http from 'http';
import https from 'https';

/**
 * Execute an HTTP/HTTPS request.
 * Returns a promise that resolves with { status, headers, body }.
 * Does NOT write to stdout — caller decides what to do with the body.
 */
export async function executeRequest({ url, method = 'GET', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const isHttps = parsed.protocol === 'https:';
    const transport = isHttps ? https : http;

    const options = {
      hostname: parsed.hostname,
      port: parsed.port || (isHttps ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method,
      headers,
    };

    let bodyAcc = '';

    const req = transport.request(options, (res) => {
      res.on('data', (chunk) => { bodyAcc += chunk; });
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: bodyAcc,
        });
      });
    });

    req.on('error', reject);

    if (body) req.write(body);
    req.end();
  });
}
