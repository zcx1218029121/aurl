import { spawn } from 'child_process';
import http from 'http';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AURL_CLI = path.join(__dirname, '../src/cli.js');

function createTestServer(responseBody = { ok: true }) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const body = typeof responseBody === 'function' ? responseBody(req) : responseBody;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    });
    server.listen(0, () => resolve(server));
  });
}

describe('hook engine', () => {
  let server;
  let baseUrl;
  let dir;

  beforeEach(async () => {
    // Default server returns { auth: ... } for header tests
    server = await createTestServer((req) => ({ auth: req.headers['x-auth-token'] }));
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;
    dir = path.join(__dirname, 'fixtures', `hook-project-${Date.now()}`);
    fs.mkdirSync(dir, { recursive: true });
  });

  afterEach(() => server.close());

  test('before hook can add headers', async () => {
    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: { baseUrl: '${baseUrl}' },
  hooks: {
    before: (req) => {
      req.headers['X-Auth-Token'] = 'secret-123';
      return req;
    }
  },
  requests: {
    getData: {
      url: '{{baseUrl}}/data',
      method: 'GET'
    }
  }
};
    `);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, 'getData'], { cwd: dir });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const response = JSON.parse(stdout.join(''));
    expect(response.auth).toBe('secret-123');
  });

  test('before hook can modify URL', async () => {
    // Close default server and create one that returns path
    server.close();
    server = await createTestServer((req) => ({ path: req.url }));
    const { port } = server.address();

    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: { baseUrl: 'http://localhost:${port}' },
  hooks: {
    before: (req) => {
      req.url = req.url + '?debug=true';
      return req;
    }
  },
  requests: {
    getData: {
      url: '{{baseUrl}}/data',
      method: 'GET'
    }
  }
};
    `);

    const stdout = [];
    const child = spawn('node', [AURL_CLI, 'getData'], { cwd: dir });

    child.stdout.on('data', (chunk) => stdout.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    const response = JSON.parse(stdout.join(''));
    expect(response.path).toBe('/data?debug=true');
  });

  test('after hook default marks 2xx as success true', async () => {
    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: { baseUrl: '${baseUrl}' },
  requests: {
    getData: {
      url: '{{baseUrl}}/data',
      method: 'GET'
    }
  }
};
    `);

    const child = spawn('node', [AURL_CLI, 'getData'], { cwd: dir });
    await new Promise((resolve) => child.on('close', resolve));

    expect(child.exitCode).toBe(0);
  });

  test('after hook returning false marks success false', async () => {
    server.close();
    server = await createTestServer((req) => ({ status: req.url.includes('error') ? 500 : 200 }));
    const { port } = server.address();

    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: { baseUrl: 'http://localhost:${port}' },
  hooks: {
    after: (res) => {
      // Custom: only 201 is success
      return res.status === 201;
    }
  },
  requests: {
    create: {
      url: '{{baseUrl}}/data',
      method: 'POST'
    }
  }
};
    `);

    const child = spawn('node', [AURL_CLI, 'create', '-X=POST'], { cwd: dir });
    await new Promise((resolve) => child.on('close', resolve));

    // Server returns 200, but after hook expects 201 → fail
    expect(child.exitCode).not.toBe(0);
  });

  test('before hook error prints to stderr without crashing', async () => {
    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: { baseUrl: '${baseUrl}' },
  hooks: {
    before: () => {
      throw new Error('hook failed');
    }
  },
  requests: {
    getData: {
      url: '{{baseUrl}}/data',
      method: 'GET'
    }
  }
};
    `);

    const stderr = [];
    const child = spawn('node', [AURL_CLI, 'getData'], { cwd: dir });

    child.stderr.on('data', (chunk) => stderr.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    // Error is printed to stderr, request continues (server returns 200)
    expect(stderr.join('')).toContain('hook failed');
    // Exit code is 0 because after hook default: 2xx = success
    expect(child.exitCode).toBe(0);
  });

  test('--assert prints descriptive error on after hook failure', async () => {
    server.close();
    server = await createTestServer((req) => ({ status: req.url.includes('error') ? 500 : 200 }));
    const { port } = server.address();

    fs.writeFileSync(path.join(dir, '.aurl.js'), `
module.exports = {
  env: { baseUrl: 'http://localhost:${port}' },
  hooks: {
    after: (res) => {
      // Custom: only 201 is success
      return res.status === 201;
    }
  },
  requests: {
    create: {
      url: '{{baseUrl}}/data',
      method: 'POST'
    }
  }
};
    `);

    const stderr = [];
    const child = spawn('node', [AURL_CLI, 'create', '-X=POST', '--assert'], { cwd: dir });

    child.stderr.on('data', (chunk) => stderr.push(chunk));
    await new Promise((resolve) => child.on('close', resolve));

    // Server returns 200, but after hook expects 201 → fail
    expect(child.exitCode).not.toBe(0);
    // --assert should print descriptive error about assertion failure
    const errOutput = stderr.join('');
    expect(errOutput).toContain('Assertion failed');
    expect(errOutput).toContain('200');
  });
});
