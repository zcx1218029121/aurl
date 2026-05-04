import { exportAsCurl } from '../src/export-curl.js';

describe('exportAsCurl', () => {
  test('generates curl command with method and URL', () => {
    const record = {
      method: 'GET',
      url: 'https://api.example.com/users',
      request: { headers: {}, body: null },
    };

    const curl = exportAsCurl(record);
    expect(curl).toBe("curl -X GET 'https://api.example.com/users'");
  });

  test('includes headers', () => {
    const record = {
      method: 'POST',
      url: 'https://api.example.com/login',
      request: {
        headers: { Authorization: 'Bearer secret', 'Content-Type': 'application/json' },
        body: '{"user":"admin"}',
      },
    };

    const curl = exportAsCurl(record);
    expect(curl).toContain("-X POST");
    expect(curl).toContain("'https://api.example.com/login'");
    expect(curl).toContain("-H 'Authorization: Bearer secret'");
    expect(curl).toContain("-H 'Content-Type: application/json'");
    expect(curl).toContain("-d '{\"user\":\"admin\"}'");
  });

  test('omits body for GET requests', () => {
    const record = {
      method: 'GET',
      url: 'https://api.example.com/users',
      request: { headers: { Authorization: 'Bearer token' }, body: null },
    };

    const curl = exportAsCurl(record);
    expect(curl).not.toContain('-d');
    expect(curl).toContain("-H 'Authorization: Bearer token'");
  });

  test('handles missing headers and body', () => {
    const record = {
      method: 'GET',
      url: 'https://api.example.com/',
      request: {},
    };

    const curl = exportAsCurl(record);
    expect(curl).toBe("curl -X GET 'https://api.example.com/'");
  });
});
