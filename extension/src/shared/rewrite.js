/**
 * URL rewriting for environment switches.
 *
 * Builds the target URL when the user picks a different environment,
 * carrying path, query, and hash across.
 *
 * Scheme: if the server was configured with one ("https://stage.example.com")
 * that is used. Otherwise it's `http://` and the destination server is left
 * to redirect to HTTPS if it wants to — users depend on bare HTTP working
 * when local dev servers don't have a valid cert.
 */

import { parseServerInput } from './hosts.js';

/**
 * @param {string} currentUrl - the URL currently loaded in the tab
 * @param {{host: string, protocol?: string}|string} target - destination
 *   server (or a bare host string)
 * @returns {string} the fully-formed URL to navigate to
 */
export function buildSwitchURL(currentUrl, target) {
  const server = typeof target === 'string' ? { host: target } : target;
  const parsed = parseServerInput(server.host);
  if (!parsed) throw new Error(`Invalid target host: ${server.host}`);

  const protocol = server.protocol ?? parsed.protocol ?? 'http';
  const url = new URL(currentUrl);
  return new URL(
    `${protocol}://${parsed.host}${url.pathname}${url.search}${url.hash}`,
  ).toString();
}
