/**
 * Host → environment matching. Pure functions over a passed-in
 * environments list so they're trivially testable (see tests/).
 */

import { parseServerInput, splitHostPort } from '../shared/hosts.js';

function stripWww(name) {
  return name.replace(/^www\./, '');
}

/**
 * How well a configured server matches the tab's host. Higher is better;
 * 0 is no match.
 *
 *   4  same host, same port (or neither has one)
 *   3  same host, server configured without a port (any port matches)
 *   2  tab is a subdomain of the server's host
 *   1  same host, different port (dev servers on variable ports)
 */
function rank(tab, server) {
  if (tab.name === server.name) {
    if (tab.port === server.port) return 4;
    return server.port ? 1 : 3;
  }
  if (tab.name.endsWith('.' + server.name) && (!server.port || server.port === tab.port)) {
    return 2;
  }
  return 0;
}

/**
 * Find the configured server that best matches a tab's host.
 *
 * The most specific match wins regardless of the order things were
 * configured in: an exact host beats a parent domain, and a longer parent
 * domain beats a shorter one. Ties go to whichever comes first.
 *
 * @param {string} host - the tab's `URL.host` (hostname plus optional :port)
 * @param {Array} environments - the configured environments list
 * @returns {Object|undefined} { name, index, type, host, protocol } of the match
 */
export function getEnvironmentServer(host, environments) {
  if (!host) return undefined;

  const tabParts = splitHostPort(host.toLowerCase());
  const tab = { name: stripWww(tabParts.name), port: tabParts.port };

  let best;
  let bestRank = 0;
  let bestLength = 0;

  (environments ?? []).forEach((environment, index) => {
    for (const server of environment.servers ?? []) {
      const parsed = parseServerInput(server.host);
      if (!parsed) continue;

      const parts = splitHostPort(parsed.host);
      const name = stripWww(parts.name);
      const score = rank(tab, { name, port: parts.port });
      if (!score) continue;

      if (score > bestRank || (score === bestRank && name.length > bestLength)) {
        bestRank = score;
        bestLength = name.length;
        best = {
          name: environment.name,
          index,
          type: server.type,
          host: parsed.host,
          protocol: server.protocol ?? parsed.protocol ?? undefined,
        };
      }
    }
  });

  return best;
}

/**
 * One server per type, so the popup never shows two "Development" buttons
 * even if stored data somehow holds two.
 */
function dedupeByType(servers) {
  const seen = new Set();
  return (servers ?? []).filter((server) => {
    if (seen.has(server.type)) return false;
    seen.add(server.type);
    return true;
  });
}

/** Servers of the environment at `index` (as returned in a match). */
export function getServersAt(index, environments) {
  return dedupeByType(environments?.[index]?.servers);
}

/** Servers of the first environment with this name. Prefer getServersAt. */
export function getServers(environmentName, environments) {
  return dedupeByType(environments.find((e) => e.name === environmentName)?.servers);
}
