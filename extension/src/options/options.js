/**
 * Options page - environment configuration + app settings.
 */

import ThemeManager from '../shared/theme-manager.js';
import { ThemeRegistry } from '../shared/themeRegistry.js';
import { EnvironmentsStore } from '../shared/environmentsStore.js';
import { parseServerInput, displayServer } from '../shared/hosts.js';
import { DEFAULT_ENVIRONMENTS } from '../background/defaultEnvironments.js';
import { SERVER_TYPES, TYPE_NAMES, serverLabel } from '../shared/servers.js';

const HOST_PLACEHOLDER = {
  development: 'localhost:3000',
  staging: 'https://staging.example.com',
  production: 'example.com',
};

// Global state
let environments = [];
let currentEnvironmentIndex = -1;
let hasUnsavedChanges = false;
let originalEnvironmentData = null;
let statusTimer = null;

document.addEventListener('DOMContentLoaded', initialize);

async function initialize() {
  try {
    await ThemeManager.initialize();
  } catch (error) {
    console.error('Error initializing theme manager:', error);
  }

  populateThemeSelector();

  // Read storage directly rather than asking the service worker. This
  // page writes the whole list back on every save, so starting from
  // anything but the stored list would overwrite the user's configuration.
  const stored = await EnvironmentsStore.load();
  environments = structuredClone(stored ?? DEFAULT_ENVIRONMENTS);
  populateEnvironmentList();
  checkPendingConfigActions();
  loadSettings();
  setupEventListeners();
  setupTabNavigation();
  updateShortcutKeyLabels();

  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.pendingConfigAction) {
      checkPendingConfigActions();
    }
  });
}

// ---------- OS-specific shortcut labels ----------

function detectOS() {
  const platform = navigator.platform.toLowerCase();
  if (platform.includes('mac')) return 'mac';
  if (platform.includes('win')) return 'windows';
  return 'linux';
}

function updateShortcutKeyLabels() {
  if (detectOS() !== 'mac') return;

  document.querySelectorAll('.shortcut-key').forEach((key) => {
    key.textContent = key.textContent.replace('Alt+', '⌥ ');
    key.classList.add('mac-shortcut');
  });

  const explanation = document.querySelector('.shortcuts-explanation');
  if (explanation) {
    explanation.innerHTML = explanation.innerHTML
      .replace(/Alt\+/g, '⌥ ')
      .replace(
        /chrome:\/\/extensions\/shortcuts/g,
        'chrome://extensions/shortcuts (on Chrome) or Safari > Settings > Extensions > Extension Name > Shortcuts',
      );
  }

  const firstStep = document.querySelector('.shortcuts-explanation ol li:first-child');
  if (firstStep) {
    firstStep.innerHTML =
      "On Chrome: Type <code>chrome://extensions/shortcuts</code> in your browser's address bar<br>" +
      'On Safari: Go to Safari > Settings > Extensions > Select this extension > Shortcuts';
  }

  const noteText = document.querySelector('.shortcuts-note-box p');
  if (noteText) {
    noteText.innerHTML =
      "<strong>Note:</strong> Chrome doesn't allow extensions to create direct links to <code>chrome://</code> URLs for security reasons. In Safari, you can access extension shortcuts through the Settings menu.";
  }
}

// ---------- Setup ----------

function populateThemeSelector() {
  const selector = document.getElementById('theme-selector');
  if (!selector) return;
  selector.innerHTML = '';
  for (const theme of ThemeRegistry.list()) {
    const option = document.createElement('option');
    option.value = theme.id;
    option.textContent = theme.displayName;
    selector.appendChild(option);
  }
}

function setupEventListeners() {
  document.getElementById('add-environment-button').addEventListener('click', addNewEnvironment);
  document.getElementById('save-environment-button').addEventListener('click', saveCurrentEnvironment);
  document.getElementById('cancel-button').addEventListener('click', cancelEditing);
  document.getElementById('delete-environment-button').addEventListener('click', deleteCurrentEnvironment);

  const themeSelector = document.getElementById('theme-selector');
  const followSystem = document.getElementById('follow-system-theme');
  const showEmoji = document.getElementById('show-emoji-icons');

  themeSelector.addEventListener('change', onThemeSelectorChange);
  followSystem.addEventListener('change', onFollowSystemChange);
  showEmoji.addEventListener('change', autoSaveSettings);

  themeSelector.addEventListener('change', updateThemePreview);
  showEmoji.addEventListener('change', updatePopupPreview);

  document.getElementById('add-server-button').addEventListener('click', () => {
    const row = addServerRow({ type: nextUnusedType(), host: '' });
    row.querySelector('.server-host').focus();
    hasUnsavedChanges = true;
  });

  // Track unsaved changes in the environment form. Delegated, because
  // server rows come and go.
  const form = document.getElementById('environment-form');
  form.addEventListener('input', () => { hasUnsavedChanges = true; });
  form.addEventListener('change', () => { hasUnsavedChanges = true; });

  window.addEventListener('beforeunload', (e) => {
    if (hasUnsavedChanges) {
      e.preventDefault();
      e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
      return e.returnValue;
    }
  });
}

// ---------- Pending actions from popup ----------

function checkPendingConfigActions() {
  chrome.storage.local.get('pendingConfigAction', (data) => {
    const action = data.pendingConfigAction;
    if (!action) return;

    // Stale entries (older than 10s) are ignored - they come from a
    // previous popup interaction that didn't intend this options-page load.
    if (Date.now() - action.timestamp < 10_000) {
      if (action.action === 'create') {
        createConfigFromHostname(action.hostname, action.url);
      } else if (action.action === 'edit') {
        // Prefer the index the popup matched; fall back to the name.
        const byIndex = environments[action.environmentIndex]?.name === action.environmentName;
        const envIndex = byIndex
          ? action.environmentIndex
          : environments.findIndex((env) => env.name === action.environmentName);
        if (envIndex !== -1) {
          setTimeout(() => {
            currentEnvironmentIndex = envIndex;
            populateEnvironmentList();
            selectEnvironment(envIndex);
            showStatus(`Editing "${action.environmentName}" configuration`);
          }, 100);
        }
      }
    }
    chrome.storage.local.remove('pendingConfigAction');
  });
}

// ---------- Environment list / editing ----------

function populateEnvironmentList() {
  const listElement = document.getElementById('environment-list');
  listElement.innerHTML = '';

  if (environments.length === 0) {
    const empty = document.createElement('div');
    empty.textContent = 'No environments configured';
    empty.className = 'empty-message';
    listElement.appendChild(empty);
    return;
  }

  environments.forEach((env, index) => {
    const item = document.createElement('div');
    item.textContent = env.name;
    item.className = 'environment-item';
    if (index === currentEnvironmentIndex) item.classList.add('active');
    item.addEventListener('click', () => selectEnvironment(index));
    listElement.appendChild(item);
  });
}

function selectEnvironment(index) {
  if (hasUnsavedChanges && currentEnvironmentIndex !== -1) {
    if (confirm('You have unsaved changes. Do you want to save them before switching?')) {
      saveCurrentEnvironment();
    } else {
      hasUnsavedChanges = false;
    }
  }

  currentEnvironmentIndex = index;
  originalEnvironmentData = JSON.parse(JSON.stringify(environments[index]));

  document.querySelectorAll('.environment-item').forEach((item, i) => {
    item.classList.toggle('active', i === index);
  });

  document.getElementById('environment-form').classList.remove('hidden');
  document.getElementById('editor-title').textContent = 'Edit Environment';

  const environment = environments[index];
  document.getElementById('project-name').value = environment.name;
  renderServerRows(environment.servers);

  hasUnsavedChanges = false;
}

// ---------- Server rows ----------

function renderServerRows(servers) {
  document.getElementById('server-rows').innerHTML = '';
  const list = servers?.length ? servers : [{ type: 'development', host: '' }];
  list.forEach((server) => addServerRow(server));
}

/** The first type no row uses yet, so "+ Add server" starts somewhere useful. */
function nextUnusedType() {
  const used = new Set(
    [...document.querySelectorAll('#server-rows .server-type')].map((select) => select.value),
  );
  return SERVER_TYPES.find((type) => !used.has(type)) ?? 'staging';
}

function addServerRow(server) {
  const row = document.createElement('div');
  row.className = 'server-row';

  const type = document.createElement('select');
  type.className = 'server-type settings-select';
  type.setAttribute('aria-label', 'Type');
  for (const value of SERVER_TYPES) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = TYPE_NAMES[value];
    type.appendChild(option);
  }
  type.value = SERVER_TYPES.includes(server.type) ? server.type : 'development';

  const label = document.createElement('input');
  label.type = 'text';
  label.className = 'server-label';
  label.placeholder = 'Label';
  label.setAttribute('aria-label', 'Label');
  label.value = server.label ?? '';

  const host = document.createElement('input');
  host.type = 'text';
  host.className = 'server-host';
  host.setAttribute('aria-label', 'Host');
  host.spellcheck = false;
  host.autocapitalize = 'off';
  host.autocomplete = 'off';
  host.value = server.host ? displayServer(server) : '';
  const syncPlaceholder = () => { host.placeholder = HOST_PLACEHOLDER[type.value]; };
  type.addEventListener('change', syncPlaceholder);
  syncPlaceholder();

  const rows = document.getElementById('server-rows');
  const rowButton = (text, title, onClick) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary-button row-button';
    button.textContent = text;
    button.title = title;
    button.setAttribute('aria-label', title);
    button.addEventListener('click', () => {
      onClick();
      hasUnsavedChanges = true;
      updateRowButtons();
    });
    return button;
  };
  const up = rowButton('↑', 'Move up', () => rows.insertBefore(row, row.previousElementSibling));
  up.classList.add('move-up');
  const down = rowButton('↓', 'Move down', () => rows.insertBefore(row.nextElementSibling, row));
  down.classList.add('move-down');
  const remove = rowButton('×', 'Remove server', () => row.remove());

  row.append(type, label, host, up, down, remove);
  rows.appendChild(row);
  updateRowButtons();
  return row;
}

/** The first row can't move up and the last can't move down. */
function updateRowButtons() {
  const rows = [...document.querySelectorAll('#server-rows .server-row')];
  rows.forEach((row, index) => {
    row.querySelector('.move-up').disabled = index === 0;
    row.querySelector('.move-down').disabled = index === rows.length - 1;
  });
}

/** "New Environment", then "New Environment 2", … so names stay distinct. */
function uniqueEnvironmentName(base) {
  const taken = new Set(environments.map((e) => e.name));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} ${n}`)) n += 1;
  return `${base} ${n}`;
}

function addNewEnvironment() {
  if (hasUnsavedChanges && currentEnvironmentIndex !== -1) {
    if (confirm('You have unsaved changes. Do you want to save them before creating a new environment?')) {
      saveCurrentEnvironment();
    } else {
      hasUnsavedChanges = false;
    }
  }

  environments.push({
    name: uniqueEnvironmentName('New Environment'),
    servers: [
      { type: 'development', host: '' },
      { type: 'production',  host: '' },
    ],
  });

  EnvironmentsStore.save(environments).then(() => {
    currentEnvironmentIndex = environments.length - 1;
    populateEnvironmentList();
    selectEnvironment(currentEnvironmentIndex);
    showStatus('New environment created');
  });
}

function saveCurrentEnvironment() {
  if (currentEnvironmentIndex === -1) return;

  const name = document.getElementById('project-name').value.trim();
  if (!name) {
    showStatus('Project name cannot be empty', true);
    return;
  }

  // Clean up what was typed: a pasted URL, a trailing slash, or capitals
  // all reduce to a plain host[:port], with the scheme remembered. Rows
  // left without an address are dropped.
  const servers = [];
  let pathDropped = false;
  for (const row of document.querySelectorAll('#server-rows .server-row')) {
    const type = row.querySelector('.server-type').value;
    const label = row.querySelector('.server-label').value.trim();
    const hostInput = row.querySelector('.server-host');
    const value = hostInput.value.trim();
    if (!value) continue;

    const rowName = label || TYPE_NAMES[type];
    const parsed = parseServerInput(value);
    if (!parsed) {
      hostInput.focus();
      showStatus(`${rowName}: "${value}" isn't a valid host. Use something like example.com or localhost:3000`, true);
      return;
    }
    const clash = servers.find((s) => s.host === parsed.host);
    if (clash) {
      hostInput.focus();
      showStatus(`${serverLabel(clash)} and ${rowName} are both ${parsed.host}. Each server needs its own host`, true);
      return;
    }
    if (parsed.hadPath) pathDropped = true;

    const server = { type, host: parsed.host };
    if (parsed.protocol) server.protocol = parsed.protocol;
    if (label) server.label = label;
    servers.push(server);
  }

  const savedIndex = currentEnvironmentIndex;
  const env = environments[savedIndex];
  env.name = name;
  env.servers = servers;

  EnvironmentsStore.save(environments).then(() => {
    populateEnvironmentList();
    // "Save before switching?" saves one environment while another is
    // being opened; don't write this one's values over the new form.
    if (currentEnvironmentIndex !== savedIndex) return;
    hasUnsavedChanges = false;
    originalEnvironmentData = JSON.parse(JSON.stringify(env));
    // Show the cleaned-up values so what's on screen is what was saved.
    renderServerRows(servers);
    showStatus(
      pathDropped
        ? 'Environment saved. Only the host is used, so paths were removed'
        : 'Environment saved',
    );
  });
}

function cancelEditing() {
  if (currentEnvironmentIndex === -1 || !originalEnvironmentData) return;
  environments[currentEnvironmentIndex] = JSON.parse(JSON.stringify(originalEnvironmentData));
  selectEnvironment(currentEnvironmentIndex);
  showStatus('Changes discarded');
}

function deleteCurrentEnvironment() {
  if (currentEnvironmentIndex === -1) return;
  if (!confirm('Are you sure you want to delete this environment?')) return;

  environments.splice(currentEnvironmentIndex, 1);
  EnvironmentsStore.save(environments).then(() => {
    if (environments.length > 0) {
      currentEnvironmentIndex = 0;
    } else {
      currentEnvironmentIndex = -1;
      document.getElementById('environment-form').classList.add('hidden');
      document.getElementById('editor-title').textContent = 'Select an environment';
    }
    populateEnvironmentList();
    if (currentEnvironmentIndex !== -1) selectEnvironment(currentEnvironmentIndex);
    showStatus('Environment deleted');
  });
}

function createConfigFromHostname(hostname, url) {
  try {
    // `hostname` is the tab's host, port included. Hostnames with no dots
    // (localhost), bare IPs, or a :port are treated as development;
    // anything else looks like a production hostname.
    const looksLocal =
      !hostname.includes('.') ||
      /^\d+\.\d+\.\d+\.\d+(:\d+)?$/.test(hostname) ||
      hostname.includes(':');

    // Remember HTTPS so switching back lands on the scheme the site uses.
    const known = { type: looksLocal ? 'development' : 'production', host: hostname };
    if (url?.startsWith('https://')) known.protocol = 'https';

    const newEnvironment = {
      name: uniqueEnvironmentName(hostname),
      servers: [known, { type: looksLocal ? 'production' : 'development', host: '' }],
    };

    environments.push(newEnvironment);
    currentEnvironmentIndex = environments.length - 1;
    populateEnvironmentList();
    document.getElementById('environment-form').classList.remove('hidden');
    document.getElementById('editor-title').textContent = 'Edit Environment';
    selectEnvironment(currentEnvironmentIndex);

    EnvironmentsStore.save(environments).then(() => {
      showStatus(`New "${hostname}" configuration created`);
    });
  } catch (error) {
    console.error('Error creating configuration from hostname:', error);
    showStatus('Error creating configuration', true);
  }
}

// ---------- Tab navigation ----------

function setupTabNavigation() {
  const tabButtons = document.querySelectorAll('.tab-button');
  const tabContents = document.querySelectorAll('.tab-content');

  tabButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const inEnvironmentsTab = document
        .getElementById('environments-tab')
        .classList.contains('active');
      if (hasUnsavedChanges && currentEnvironmentIndex !== -1 && inEnvironmentsTab) {
        if (confirm('You have unsaved changes. Do you want to save them before switching tabs?')) {
          saveCurrentEnvironment();
        } else {
          hasUnsavedChanges = false;
        }
      }

      tabButtons.forEach((btn) => btn.classList.remove('active'));
      tabContents.forEach((content) => content.classList.add('hidden'));

      button.classList.add('active');
      const tabId = button.getAttribute('data-tab');
      document.getElementById(tabId).classList.remove('hidden');
    });
  });
}

// ---------- Settings ----------

function loadSettings() {
  const settings = ThemeManager.getSettings();
  document.getElementById('theme-selector').value =
    settings.userPreferredTheme || settings.theme;
  document.getElementById('follow-system-theme').checked = settings.followSystemTheme;
  document.getElementById('show-emoji-icons').checked = settings.showEmojiIcons;
  updatePopupPreview();
}

function autoSaveSettings() {
  ThemeManager.saveSettings(collectSettingsFromUI()).then(() => {
    showStatus('Settings saved automatically');
    updatePopupPreview();
  });
}

function onThemeSelectorChange() {
  // Picking a theme from the dropdown is an explicit user preference,
  // so we override any system-dark-mode auto-apply.
  autoSaveSettings();
}

function onFollowSystemChange(event) {
  const followSystem = event.target.checked;
  if (followSystem && ThemeManager.detectSystemTheme() === 'dark') {
    // Apply dark immediately without changing the user's preferred theme
    // so when they later disable follow-system, their choice is restored.
    ThemeManager.applyTheme('dark', false);
  }
  autoSaveSettings();
}

function collectSettingsFromUI() {
  return {
    theme: document.getElementById('theme-selector').value,
    followSystemTheme: document.getElementById('follow-system-theme').checked,
    showEmojiIcons: document.getElementById('show-emoji-icons').checked,
  };
}

function updateThemePreview() {
  const selectedTheme = document.getElementById('theme-selector').value;
  ThemeManager.applyTheme(selectedTheme, true);
  updatePopupPreview();
}

function updatePopupPreview() {
  const showEmoji = document.getElementById('show-emoji-icons').checked;
  const popupPreview = document.getElementById('environment-links');
  popupPreview.classList.toggle('emoji-disabled', !showEmoji);

  const currentTheme = document.getElementById('theme-selector').value;
  ThemeRegistry.list().forEach((t) => popupPreview.classList.remove(`theme-${t.id}`));
  popupPreview.classList.add(`theme-${currentTheme}`);

  const links = document.querySelectorAll('#link-list a');
  links.forEach((link) => link.classList.remove('active'));
  if (links[1]) links[1].classList.add('active'); // make staging active
}

function showStatus(message, isError = false) {
  const statusElement = document.getElementById('status-message');
  statusElement.textContent = message;
  statusElement.className = isError ? 'error' : 'success';
  // Longer messages (validation errors) stay up long enough to read, and
  // a new message cancels the previous one's timer so it isn't cut short.
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    statusElement.textContent = '';
    statusElement.className = '';
  }, isError || message.length > 40 ? 8000 : 3000);
}
