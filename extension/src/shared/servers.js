/**
 * Helpers for an environment's server list.
 *
 * An environment holds any number of servers. Each has a `type` — one of
 * the three flavours, which sets its colour, icon, and which keyboard
 * shortcut reaches it — and an optional free-text `label`. Several
 * servers may share a type ("Staging EU", "Staging US").
 */

import { parseServerInput } from './hosts.js';

export const SERVER_TYPES = ['development', 'staging', 'production'];

export const TYPE_NAMES = {
  development: 'Development',
  staging: 'Staging',
  production: 'Production',
};

export function typeName(type) {
  return TYPE_NAMES[type] ?? String(type ?? '');
}

/**
 * The name to show for a server: its label if it has one, otherwise its
 * type. When unlabelled servers share a type, the host is appended so
 * they can be told apart.
 *
 * @param {Object} server
 * @param {Array} [siblings] - the environment's full server list
 */
export function serverLabel(server, siblings = []) {
  const label = server.label?.trim();
  if (label) return label;

  const name = typeName(server.type);
  const twins = siblings.filter(
    (s) => s !== server && s.type === server.type && !s.label?.trim() && s.host?.trim(),
  );
  if (!twins.length) return name;
  return `${name} · ${parseServerInput(server.host)?.host ?? server.host}`;
}

/**
 * Which server a "switch to <type>" shortcut should go to.
 *
 * Goes to the first server of that type. If the tab is already on a
 * server of that type, moves on to the next one (wrapping round), so
 * pressing the shortcut again steps through all of them.
 *
 * @param {Array} servers - the environment's server list
 * @param {number} currentIndex - index of the server the tab is on
 * @param {string} targetType
 * @returns {Object|undefined} the server to switch to; undefined when
 *   there is nowhere to go
 */
export function pickShortcutTarget(servers, currentIndex, targetType) {
  const candidates = [];
  (servers ?? []).forEach((server, index) => {
    if (server.type === targetType && server.host?.trim()) candidates.push(index);
  });
  if (!candidates.length) return undefined;

  const position = candidates.indexOf(currentIndex);
  if (position === -1) return servers[candidates[0]];
  if (candidates.length === 1) return undefined; // already there
  return servers[candidates[(position + 1) % candidates.length]];
}
