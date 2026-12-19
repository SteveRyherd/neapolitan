/**
 * chrome.runtime.onMessage handler. Routes requests from the popup and
 * options page; the action names are defined as constants in
 * src/shared/messages.js so typos surface as ReferenceErrors.
 *
 * Every reply waits for `ready`, so a request that wakes the worker gets
 * the stored configuration rather than the empty placeholder.
 */

import { Messages } from '../shared/messages.js';
import { isHttpUrl } from '../shared/hosts.js';
import { getEnvironmentServer, getServers, getServersAt } from './matcher.js';
import { ready, state } from './state.js';
import { DEFAULT_ENVIRONMENTS } from './defaultEnvironments.js';

function respondWithTabState(tabId, sendResponse) {
  chrome.tabs.get(tabId, (tab) => {
    if (chrome.runtime.lastError || !tab?.url) {
      sendResponse(null);
      return;
    }
    if (!isHttpUrl(tab.url)) {
      sendResponse({ matchingServer: undefined, servers: [], currentURL: tab.url });
      return;
    }
    try {
      const matchingServer = getEnvironmentServer(new URL(tab.url).host, state.environments);
      const servers = matchingServer
        ? getServersAt(matchingServer.index, state.environments)
        : [];
      sendResponse({ matchingServer, servers, currentURL: tab.url });
    } catch (error) {
      console.error('Error processing tab state:', error);
      sendResponse(null);
    }
  });
}

function respond(message, sendResponse) {
  switch (message.action) {
    case Messages.GET_STATE:
      if (message.tabId) {
        respondWithTabState(message.tabId, sendResponse);
        return;
      }
      sendResponse({
        matchingServer: state.matchingServer,
        currentURL: state.currentURL,
        tabID: state.tabID,
      });
      return;

    case Messages.GET_SERVERS:
      sendResponse(getServers(message.environmentName, state.environments));
      return;

    case Messages.GET_ENVIRONMENTS:
      sendResponse(state.environments);
      return;

    case Messages.GET_DEFAULT_ENVIRONMENTS:
      sendResponse(DEFAULT_ENVIRONMENTS);
      return;
  }
}

const ANSWERED = new Set([
  Messages.GET_STATE,
  Messages.GET_SERVERS,
  Messages.GET_ENVIRONMENTS,
  Messages.GET_DEFAULT_ENVIRONMENTS,
]);

export function handleMessage(message, sender, sendResponse) {
  // ENVIRONMENTS_UPDATED / SETTINGS_UPDATED are accepted but need no
  // reply: the storage subscriptions in state.js already react to writes.
  if (!ANSWERED.has(message?.action)) return false;

  ready.then(() => respond(message, sendResponse));
  return true; // reply is async
}
