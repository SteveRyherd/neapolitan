/**
 * Service worker entry point.
 *
 * MV3 requires event listeners to be registered synchronously on every
 * worker boot — the worker can be torn down between events, so we wire
 * up all listeners up front. State hydrates in the background; each
 * handler awaits `ready` (state.js) before reading it.
 *
 * Anything more substantive lives in src/background/<file>.js; this file
 * exists only to compose those modules.
 */

import { ready } from './background/state.js';
import { handleTabUpdated, refreshAllTabs } from './background/iconController.js';
import { handleMessage } from './background/messages.js';
import { handleCommand } from './background/commands.js';
import { EnvironmentsStore } from './shared/environmentsStore.js';
import { Settings } from './shared/settings.js';

chrome.tabs.onUpdated.addListener(handleTabUpdated);
chrome.runtime.onMessage.addListener(handleMessage);
chrome.commands.onCommand.addListener(handleCommand);

// Already-open tabs keep their old icon until they navigate, so repaint
// them whenever the configuration changes or the extension (re)starts.
// state.js registered its own storage listeners first, so state is
// current by the time these run.
const repaint = () => ready.then(refreshAllTabs);
EnvironmentsStore.onChange(repaint);
Settings.onChange(repaint);
chrome.runtime.onInstalled.addListener(repaint);
chrome.runtime.onStartup.addListener(repaint);
