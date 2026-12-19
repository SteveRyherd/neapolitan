/**
 * Popup script - renders the environment switcher dropdown.
 *
 * Reads current tab state from the service worker, asks for the
 * environment's server list, and renders one button per server type.
 */

import ThemeManager from '../shared/theme-manager.js';
import { Messages } from '../shared/messages.js';
import { buildSwitchURL } from '../shared/rewrite.js';
import { isHttpUrl } from '../shared/hosts.js';
import { serverLabel } from '../shared/servers.js';

const EMOJI = {
  development: '🍫',
  staging:     '🍓',
  production:  '🍦',
};

const TEXT_INDICATOR = {
  development: 'D',
  staging:     'S',
  production:  'P',
};

const BADGE_CLASS = {
  development: 'dev-icon-badge',
  staging:     'staging-icon-badge',
  production:  'prod-icon-badge',
};

let currentTabId = null;
let appSettings = ThemeManager.getSettings();

document.addEventListener('DOMContentLoaded', initialize);

async function initialize() {
  try {
    appSettings = await ThemeManager.initialize();
  } catch (error) {
    console.error('Error initializing theme manager:', error);
  }

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs?.length) {
      setTitle('Error: No active tab');
      return;
    }
    currentTabId = tabs[0].id;
    loadStateForTab(currentTabId);
    chrome.tabs.onActivated.addListener(handleTabChange);
  });
}

window.addEventListener('unload', () => {
  chrome.tabs.onActivated.removeListener(handleTabChange);
});

function handleTabChange(activeInfo) {
  currentTabId = activeInfo.tabId;
  loadStateForTab(currentTabId);
}

function loadStateForTab(tabId) {
  chrome.runtime.sendMessage({ action: Messages.GET_STATE, tabId }, (state) => {
    // If the user switched tabs while we were waiting, drop this response.
    if (tabId !== currentTabId) return;

    if (!state) {
      setTitle('Error loading state');
      return;
    }

    const { matchingServer, servers, currentURL } = state;
    if (!matchingServer || !currentURL) {
      displayNoEnvironmentMessage();
      return;
    }

    // The worker sends the matched environment's own servers, so two
    // environments that share a name can't be confused with each other.
    displayEnvironmentServers(servers, matchingServer, currentURL);
  });
}

function displayEnvironmentServers(servers, currentServer, currentURL) {
  ThemeManager.applyEnvironmentStyling(currentServer.type);

  // Head the popup with where the tab is now — users want to see at a
  // glance whether they're on Production, Staging, or Development.
  const current = servers?.[currentServer.serverIndex] ?? currentServer;
  setTitle(serverLabel(current, servers ?? []));

  const linkList = document.getElementById('link-list');
  linkList.innerHTML = '';

  if (!servers?.length) return;

  // Skip servers with an empty host - those are placeholders created when
  // the user runs the "Create configuration" flow but hasn't filled in
  // the other side yet. Rendering them would crash on URL construction.
  servers.forEach((server, index) => {
    if (!server.host?.trim()) return;
    try {
      const link = renderServerLink(server, serverLabel(server, servers), currentURL);
      // Several servers can share a type, so "active" is this exact server.
      if (index === currentServer.serverIndex) link.querySelector('a').classList.add('active');
      linkList.appendChild(link);
    } catch (error) {
      // One unreadable host shouldn't take the other buttons down with it.
      console.error('Skipping server with invalid host:', server.host, error);
    }
  });

  linkList.appendChild(renderEditConfigLink(currentServer));
}

function renderServerLink(server, label, currentURL) {
  const li = document.createElement('li');
  const link = document.createElement('a');

  const content = document.createElement('div');
  content.className = 'link-content';
  content.style.display = 'flex';
  content.style.alignItems = 'center';
  content.style.gap = '8px';

  content.appendChild(renderBadge(server.type));
  const nameSpan = document.createElement('span');
  nameSpan.textContent = label;
  content.appendChild(nameSpan);

  link.appendChild(content);

  const targetUrl = buildSwitchURL(currentURL, server);
  link.href = targetUrl;
  link.title = targetUrl;
  link.dataset.url = targetUrl;
  link.addEventListener('click', loadEnvironment);
  link.addEventListener('auxclick', loadEnvironment); // middle-click

  li.appendChild(link);
  return li;
}

function renderBadge(serverType) {
  const badge = document.createElement('span');
  badge.className = 'icon-badge';
  if (BADGE_CLASS[serverType]) badge.classList.add(BADGE_CLASS[serverType]);

  if (appSettings.showEmojiIcons) {
    const icon = document.createElement('span');
    icon.className = 'emoji-icon';
    icon.textContent = EMOJI[serverType] ?? '';
    badge.appendChild(icon);
  } else {
    const indicator = document.createElement('span');
    indicator.style.fontSize = 'var(--font-size-xs)';
    indicator.style.fontWeight = 'var(--font-weight-bold)';
    indicator.style.color = '#000000';
    indicator.textContent = TEXT_INDICATOR[serverType] ?? '';
    badge.appendChild(indicator);
  }

  return badge;
}

function renderEditConfigLink(currentServer) {
  const li = document.createElement('li');
  const link = document.createElement('a');
  link.textContent = 'Edit configuration';
  link.href = '#';
  link.className = 'edit-config-link';
  link.style.marginTop = 'var(--spacing-lg)';

  link.addEventListener('click', () => {
    chrome.storage.local.set({
      pendingConfigAction: {
        action: 'edit',
        environmentName: currentServer.name,
        environmentIndex: currentServer.index,
        timestamp: Date.now(),
      },
    }, () => chrome.runtime.openOptionsPage());
  });

  li.appendChild(link);
  return li;
}

function loadEnvironment(event) {
  if (event.type === 'auxclick' && event.button !== 1) return;

  event.preventDefault();
  const targetUrl = this.dataset.url;

  // Ctrl/Cmd-click and middle-click open the environment in a new tab.
  if (event.ctrlKey || event.metaKey || event.button === 1) {
    chrome.tabs.create({ url: targetUrl }, () => window.close());
    return;
  }

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs?.length) {
      chrome.tabs.update(tabs[0].id, { url: targetUrl });
      window.close();
    }
  });
}

function displayNoEnvironmentMessage() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs?.length) return;

    const linkList = document.getElementById('link-list');
    linkList.innerHTML = '';

    // Browser pages (chrome://, about:, file://) can't be switched, so
    // don't offer to create a configuration for them.
    if (!isHttpUrl(tabs[0].url)) {
      setTitle('Not a web page');
      linkList.appendChild(renderMessage("This page can't be switched between environments."));
      return;
    }

    // host, not hostname: the port is part of which server this is.
    const hostname = new URL(tabs[0].url).host;

    setTitle('No matching environment');

    linkList.appendChild(renderMessage("Current site doesn't match any configured environments."));
    linkList.appendChild(renderCreateConfigLink(hostname, tabs[0].url));
  });
}

function renderMessage(text) {
  const li = document.createElement('li');
  const message = document.createElement('div');
  message.textContent = text;
  message.style.padding = 'var(--spacing-md)';
  message.style.color = 'var(--text-muted)';
  li.appendChild(message);
  return li;
}

function renderCreateConfigLink(hostname, url) {
  const li = document.createElement('li');
  const link = document.createElement('a');
  link.textContent = 'Create Configuration';
  link.href = '#';
  link.className = 'edit-config-link';
  link.style.display = 'block';
  link.style.padding = 'var(--spacing-md)';
  link.style.marginTop = 'var(--spacing-md)';
  link.style.textAlign = 'center';
  link.style.backgroundColor = 'var(--chocolate-base)';
  link.style.color = 'var(--text-light)';
  link.style.borderRadius = 'var(--radius-sm)';
  link.style.textDecoration = 'none';

  link.addEventListener('click', () => {
    chrome.storage.local.set({
      pendingConfigAction: {
        action: 'create',
        hostname,
        url,
        timestamp: Date.now(),
      },
    }, () => chrome.runtime.openOptionsPage());
  });

  li.appendChild(link);
  return li;
}

function setTitle(text) {
  const el = document.getElementById('popup-title');
  if (el) el.textContent = text;
}
