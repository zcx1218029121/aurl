/**
 * Parse CLI arguments into structured flags.
 * Handles: --key=value, -X=value, -H "K: V", -d "body"
 */
export function parseFlags(argv) {
  const flags = {};
  const headers = [];
  let i = 0;

  while (i < argv.length) {
    const arg = argv[i];

    // --key=value or -X=value
    const kvMatch = arg.match(/^--?([a-zA-Z0-9_-]+)=(.*)$/);
    if (kvMatch) {
      flags[kvMatch[1]] = kvMatch[2];
      i++;
      continue;
    }

    // -H "K: V" or --header "K: V"
    if (arg === '-H' || arg === '--header') {
      headers.push(argv[++i]);
      i++;
      continue;
    }

    // -d "body" or --data "body"
    if (arg === '-d' || arg === '--data') {
      flags['d'] = argv[++i];
      i++;
      continue;
    }

    // -X GET or --request GET
    if (arg === '-X' || arg === '--request') {
      flags['X'] = argv[++i];
      i++;
      continue;
    }

    // --flag (boolean flag without =value)
    if (arg.startsWith('--')) {
      const flagName = arg.slice(2);
      if (flagName && !flagName.includes('=')) {
        flags[flagName] = true;
        i++;
        continue;
      }
    }

    i++;
  }

  if (headers.length > 0) flags['H'] = headers;
  return flags;
}

/**
 * Replace {placeholder} values from flags into a string.
 * @param str - the string containing {placeholder} tokens
 * @param flags - the parsed CLI flags
 * @param skipKeys - keys in flags to skip (e.g. HTTP metadata like H, d, X)
 */
export function injectParams(str, flags, skipKeys = []) {
  let result = str;
  for (const [key, value] of Object.entries(flags)) {
    if (skipKeys.includes(key)) continue;
    result = result.replace(new RegExp(`\\{${key}\\}`, 'g'), value);
  }
  return result;
}

/**
 * Parse -H "K: V" strings into a headers object.
 */
export function parseHeaders(headers) {
  const result = {};
  for (const h of headers) {
    const idx = h.indexOf(':');
    if (idx === -1) continue;
    result[h.slice(0, idx).trim()] = h.slice(idx + 1).trim();
  }
  return result;
}
