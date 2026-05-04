/**
 * Export a history record as a curl command string.
 * @param record - history record with method, url, request.headers, request.body
 * @returns curl command string
 */
export function exportAsCurl(record) {
  const method = record.method || 'GET';
  const url = record.url;
  const headers = record.request?.headers || {};
  const body = record.request?.body;

  let cmd = `curl -X ${method} '${url}'`;

  for (const [k, v] of Object.entries(headers)) {
    cmd += ` -H '${k}: ${v}'`;
  }

  if (body) {
    cmd += ` -d '${body}'`;
  }

  return cmd;
}
