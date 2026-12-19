// The service worker is restarted by the event it then has to answer, and
// that event arrives before chrome.storage has been read. These tests run
// the real worker modules against a fake `chrome` whose storage is slow.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const stored = {
  environments: [
    { name: 'Mine', servers: [
      { type: 'development', host: 'localhost:3000' },
      { type: 'production', host: 'https://mine.example/' },
    ] },
  ],
};
const updates = [];
const icons = [];
const noop = { addListener() {} };

globalThis.chrome = {
  storage: {
    local: {
      get: (key, cb) => setTimeout(() => cb({ [key]: stored[key] }), 30),
      set: (_value, cb) => cb?.(),
    },
    onChanged: noop,
  },
  runtime: { lastError: undefined, onMessage: noop, onInstalled: noop, onStartup: noop },
  commands: { onCommand: noop },
  action: { enable() {}, setTitle() {}, setIcon: (details) => icons.push(details) },
  tabs: {
    onUpdated: noop,
    get: (id, cb) => cb({ id, url: 'http://localhost:3000/a?b=1#c' }),
    query: (_q, cb) => cb([{ id: 7, url: 'http://localhost:3000/a?b=1#c' }]),
    update: (id, props) => updates.push({ id, ...props }),
  },
};

// Importing the entry point boots the worker; nothing below waits for it.
await import('../extension/src/background.js');
const { handleMessage } = await import('../extension/src/background/messages.js');
const { handleCommand } = await import('../extension/src/background/commands.js');
const { handleTabUpdated } = await import('../extension/src/background/iconController.js');

const ask = (message) =>
  new Promise((resolve) => assert.equal(handleMessage(message, {}, resolve), true));

test('a message that wakes the worker gets the stored configuration', async () => {
  const [envs, tabState] = await Promise.all([
    ask({ action: 'getEnvironments' }),
    ask({ action: 'getState', tabId: 7 }),
  ]);
  assert.equal(envs[0].name, 'Mine');
  assert.equal(tabState.matchingServer.type, 'development');
  assert.equal(tabState.servers.length, 2);
});

test('a shortcut that wakes the worker still switches', async () => {
  await handleCommand('switch-3-production');
  assert.deepEqual(updates, [{ id: 7, url: 'https://mine.example/a?b=1#c' }]);
});

test('a navigation that wakes the worker gets the right icon', async () => {
  icons.length = 0;
  await handleTabUpdated(7, { status: 'loading' }, { url: 'http://localhost:3000/' });
  assert.match(icons[0].path[16], /development-16\.png$/);
});

test('notification-only messages are not held open', () => {
  assert.equal(handleMessage({ action: 'environmentsUpdated' }, {}, () => {}), false);
});
