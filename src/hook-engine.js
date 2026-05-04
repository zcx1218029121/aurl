/**
 * HookEngine executes before/after hooks defined in .aurl.js config.
 * Hooks are JS functions that can modify the request or evaluate success.
 */

/**
 * Execute the before hook if defined.
 * Modifies req in place and returns it.
 * Errors are caught and printed to stderr, request continues with original req.
 */
export function runBeforeHook(config, req) {
  if (!config.hooks || !config.hooks.before) return req;

  try {
    const modified = config.hooks.before(req);
    return modified || req;
  } catch (err) {
    console.error('[before hook error]', err.message);
    return req;
  }
}

/**
 * Execute the after hook if defined.
 * Returns { success, status, body, headers } based on response and hook result.
 * Errors are caught and printed to stderr, falls back to default (status < 400).
 */
export function runAfterHook(config, res) {
  // Default: 2xx is success
  const defaultSuccess = res.status >= 200 && res.status < 400;

  if (!config.hooks || !config.hooks.after) {
    return { ...res, success: defaultSuccess };
  }

  try {
    const hookResult = config.hooks.after(res);
    return { ...res, success: !!hookResult };
  } catch (err) {
    console.error('[after hook error]', err.message);
    return { ...res, success: defaultSuccess };
  }
}
