/**
 * In-memory state for the service worker. Hydrated from chrome.storage
 * on cold start and kept in sync with storage changes from any context.
 *
 * The worker is torn down when idle and restarted by the next event, and
 * that event is delivered before the storage read below has finished.
 * Every handler must therefore `await ready` before reading `state` —
 * otherwise it sees the empty placeholders.
 */

import { Settings } from '../shared/settings.js';
import { EnvironmentsStore } from '../shared/environmentsStore.js';
import { DEFAULT_ENVIRONMENTS } from './defaultEnvironments.js';

export const state = {
  matchingServer: undefined,
  currentURL: null,
  tabID: null,
  environments: [],
  settings: Settings.defaults(),
};

export async function reloadEnvironments() {
  const stored = await EnvironmentsStore.load();
  state.environments = stored ?? DEFAULT_ENVIRONMENTS;
}

export async function reloadSettings() {
  state.settings = await Settings.load();
}

// Subscriptions are registered synchronously at module load, as MV3
// requires for listeners.
EnvironmentsStore.onChange((envs) => {
  state.environments = envs ?? DEFAULT_ENVIRONMENTS;
});
Settings.onChange((next) => {
  state.settings = next;
});

/** Resolves once state.environments and state.settings are hydrated. */
export const ready = Promise.all([reloadEnvironments(), reloadSettings()]).then(
  () => undefined,
  (error) => {
    console.error('Error loading stored state:', error);
  },
);
