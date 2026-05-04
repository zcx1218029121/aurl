/**
 * Replace {{variable}} placeholders in a string with values.
 * Priority: flags > env > process.env
 */
export function interpolate(str, env = {}, flags = {}) {
  return str.replace(/\{\{(\w+)\}\}/g, (match, name) => {
    if (flags[name] !== undefined) return flags[name];
    if (env[name] !== undefined) return env[name];
    if (process.env[name] !== undefined) return process.env[name];
    throw new Error(`Missing env variable: ${name}`);
  });
}
