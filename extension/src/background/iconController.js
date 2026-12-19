/**
 * Per-tab icon + tooltip updates.
 *
 * Collapses the matched and unmatched cases onto one code path: every
 * outcome (including "tab navigated to a non-HTTP URL") writes a fresh
 * icon, so the previous environment's icon never leaks across navigations.
 */

import { IconSetRegistry } from '../shared/iconSetRegistry.js';
import { isHttpUrl } from '../shared/hosts.js';
import { typeName } from '../shared/servers.js';
import { getEnvironmentServer } from './matcher.js';
import { ready, state } from './state.js';

const EMOJI = {
  development: '🍫',
  staging: '🍓',
  production: '🍦',
};

function tooltipFor(matchingServer, settings) {
  if (!matchingServer) return 'No Environment Match';
  const label = matchingServer.label?.trim();
  const name = label ? `${label} (${typeName(matchingServer.type)})` : typeName(matchingServer.type);
  const emoji = settings.showEmojiIcons ? EMOJI[matchingServer.type] : undefined;
  return emoji ? `Currently Viewing: ${name} (${emoji})` : `Currently Viewing: ${name}`;
}

export function updateExtensionIcon(tabId, matchingServer, settings) {
  const iconSet = settings.iconSet ?? IconSetRegistry.defaultId();
  const type = matchingServer?.type ?? 'unmatched';

  chrome.action.enable(tabId);
  chrome.action.setIcon({
    tabId,
    path: {
      16: IconSetRegistry.iconPath(iconSet, type, 16),
      32: IconSetRegistry.iconPath(iconSet, type, 32),
    },
  });
  chrome.action.setTitle({
    tabId,
    title: tooltipFor(matchingServer, settings),
  });
}

/** Match a tab's URL against the current config. Undefined for non-HTTP. */
function matchFor(tabUrl) {
  if (!isHttpUrl(tabUrl)) return undefined;
  try {
    return getEnvironmentServer(new URL(tabUrl).host, state.environments);
  } catch (error) {
    console.error('Error checking URL:', error);
    return undefined;
  }
}

/**
 * chrome.tabs.onUpdated listener. Reacts to both full page loads and
 * SPA-style pushState navigations (changeInfo.url present).
 *
 * Non-HTTP URLs (chrome://, about:, file://) still get an icon update so
 * a previously matched tab doesn't keep showing its old environment.
 */
export async function handleTabUpdated(tabId, changeInfo, tab) {
  if (!changeInfo.url && changeInfo.status !== 'loading') return;
  if (!tab.url) return;

  await ready;

  const matchingServer = matchFor(tab.url);
  state.matchingServer = matchingServer;
  state.currentURL = isHttpUrl(tab.url) ? tab.url : null;
  state.tabID = tabId;
  updateExtensionIcon(tabId, matchingServer, state.settings);
}

/** Repaint every open tab's icon, e.g. after the configuration changes. */
export function refreshAllTabs() {
  chrome.tabs.query({}, (tabs) => {
    for (const tab of tabs ?? []) {
      if (tab.id == null || !tab.url) continue;
      updateExtensionIcon(tab.id, matchFor(tab.url), state.settings);
    }
  });
}
