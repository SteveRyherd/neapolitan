// Run with:  node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { serverLabel, pickShortcutTarget } from '../extension/src/shared/servers.js';
import { getEnvironmentServer, getServersAt } from '../extension/src/background/matcher.js';

// The reviewer's case: six domains, more than one of each type.
const six = [
  { type: 'development', host: 'localhost:3000', label: 'Local' },
  { type: 'development', host: 'dev.example.com' },
  { type: 'staging', host: 'staging-eu.example.com', label: 'Staging EU' },
  { type: 'staging', host: 'staging-us.example.com', label: 'Staging US' },
  { type: 'production', host: 'example.com' },
  { type: 'production', host: 'example.co.uk', protocol: 'https' },
];
const envs = [{ name: 'Shop', servers: six }];

test('every server in a project is matched and kept', () => {
  six.forEach((server, serverIndex) => {
    const match = getEnvironmentServer(server.host, envs);
    assert.equal(match.serverIndex, serverIndex, server.host);
    assert.equal(match.type, server.type);
  });
  assert.equal(getServersAt(0, envs).length, 6);
});

test('a match carries its label', () => {
  assert.equal(getEnvironmentServer('staging-us.example.com', envs).label, 'Staging US');
  assert.equal(getEnvironmentServer('example.com', envs).label, undefined);
});

test('serverLabel prefers the label, then the type', () => {
  assert.equal(serverLabel(six[0], six), 'Local');
  assert.equal(serverLabel(six[2], six), 'Staging EU');
  // The only unlabelled development server needs no host to tell it apart.
  assert.equal(serverLabel(six[1], six), 'Development');
  assert.equal(serverLabel({ type: 'production', host: 'a.test' }), 'Production');
});

test('unlabelled servers of one type are told apart by host', () => {
  assert.equal(serverLabel(six[4], six), 'Production · example.com');
  assert.equal(serverLabel(six[5], six), 'Production · example.co.uk');
  const legacy = [{ type: 'staging', host: 'https://A.test/' }, { type: 'staging', host: 'b.test' }];
  assert.equal(serverLabel(legacy[0], legacy), 'Staging · a.test');
});

test('a shortcut goes to the first server of its type', () => {
  assert.equal(pickShortcutTarget(six, 4, 'staging'), six[2]);
  assert.equal(pickShortcutTarget(six, 2, 'production'), six[4]);
});

test('repeating a shortcut steps through servers of that type', () => {
  assert.equal(pickShortcutTarget(six, 2, 'staging'), six[3]);
  assert.equal(pickShortcutTarget(six, 3, 'staging'), six[2]); // wraps
});

test('a shortcut does nothing when there is nowhere to go', () => {
  const two = [{ type: 'development', host: 'a.test' }, { type: 'production', host: 'b.test' }];
  assert.equal(pickShortcutTarget(two, 0, 'development'), undefined); // already there
  assert.equal(pickShortcutTarget(two, 0, 'staging'), undefined); // none configured
  const placeholder = [{ type: 'development', host: 'a.test' }, { type: 'production', host: '' }];
  assert.equal(pickShortcutTarget(placeholder, 0, 'production'), undefined);
  assert.equal(pickShortcutTarget(undefined, 0, 'production'), undefined);
});
