// Run with:  node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { getEnvironmentServer, getServersAt } from '../extension/src/background/matcher.js';
import { buildSwitchURL } from '../extension/src/shared/rewrite.js';
import { parseServerInput, displayServer } from '../extension/src/shared/hosts.js';
import { DEFAULT_ENVIRONMENTS } from '../extension/src/background/defaultEnvironments.js';

const project = (name, hosts) => ({
  name,
  servers: Object.entries(hosts).map(([type, host]) => ({ type, host })),
});
const typeFor = (url, environments) =>
  getEnvironmentServer(new URL(url).host, environments)?.type;

test('parseServerInput cleans up what users type', () => {
  assert.deepEqual(parseServerInput('www.google.com/'), { host: 'www.google.com', protocol: null, hadPath: false });
  assert.deepEqual(parseServerInput('  Example.COM  '), { host: 'example.com', protocol: null, hadPath: false });
  assert.deepEqual(parseServerInput('https://example.com'), { host: 'example.com', protocol: 'https', hadPath: false });
  assert.deepEqual(parseServerInput('http://localhost:3000/'), { host: 'localhost:3000', protocol: 'http', hadPath: false });
  assert.deepEqual(parseServerInput('https://stage.example.com:8443/app?x=1'), { host: 'stage.example.com:8443', protocol: 'https', hadPath: true });
  assert.deepEqual(parseServerInput('example.com:443'), { host: 'example.com:443', protocol: 'https', hadPath: false });
  assert.equal(parseServerInput('[::1]:3000').host, '[::1]:3000');
  assert.equal(parseServerInput('my_app.test').host, 'my_app.test');
  assert.equal(parseServerInput('192.168.1.10:8080').host, '192.168.1.10:8080');
  assert.equal(parseServerInput('münchen.example').host, 'xn--mnchen-3ya.example');
});

test('parseServerInput rejects empty and non-web input', () => {
  for (const bad of ['', '   ', null, undefined, 'ftp://example.com', 'not a host', 'http://', 'exa mple.com', 'a%20b.com', '-', 'example.com,other.com']) {
    assert.equal(parseServerInput(bad), null, String(bad));
  }
});

test('displayServer shows the scheme only when one was given', () => {
  assert.equal(displayServer({ host: 'example.com' }), 'example.com');
  assert.equal(displayServer({ host: 'example.com', protocol: 'https' }), 'https://example.com');
  assert.equal(displayServer({ host: 'https://Example.com/' }), 'https://example.com');
});

test('hosts saved by older versions still match (trailing slash, scheme, capitals)', () => {
  assert.equal(typeFor('https://www.google.com/maps', [project('g', { production: 'www.google.com/' })]), 'production');
  assert.equal(typeFor('https://example.com/a', [project('e', { production: 'https://example.com' })]), 'production');
  assert.equal(typeFor('https://example.com/a', [project('e', { production: 'Example.com' })]), 'production');
});

test('www is ignored on either side', () => {
  assert.equal(typeFor('https://example.com/', [project('e', { production: 'www.example.com' })]), 'production');
  assert.equal(typeFor('https://www.example.com/', [project('e', { production: 'example.com' })]), 'production');
});

test('ports tell servers on the same host apart', () => {
  const envs = [project('app', { development: 'localhost:3000', staging: 'localhost:4000', production: 'example.com' })];
  assert.equal(typeFor('http://localhost:3000/a', envs), 'development');
  assert.equal(typeFor('http://localhost:4000/a', envs), 'staging');
  // An unlisted port still falls back to a server on that host.
  assert.equal(typeFor('http://localhost:5173/a', envs), 'development');
});

test('a server configured without a port matches any port', () => {
  assert.equal(typeFor('http://localhost:5173/', [project('app', { development: 'localhost' })]), 'development');
});

test('the most specific match wins, whatever the order', () => {
  const envs = [
    project('A', { production: 'example.com' }),
    project('B', { development: 'app.example.com' }),
  ];
  assert.equal(getEnvironmentServer('app.example.com', envs).name, 'B');
  assert.equal(getEnvironmentServer('other.example.com', envs).name, 'A');
  assert.equal(getEnvironmentServer('deep.app.example.com', envs).name, 'B');

  const inOne = [project('P', { production: 'example.com', staging: 'staging.example.com' })];
  assert.equal(typeFor('https://staging.example.com/', inOne), 'staging');
});

test('unrelated hosts do not match', () => {
  const envs = [project('e', { production: 'example.com' }), project('f', { production: 'foo' })];
  assert.equal(getEnvironmentServer('notexample.com', envs), undefined);
  assert.equal(getEnvironmentServer('example.com.evil.test', envs), undefined);
  assert.equal(getEnvironmentServer('foo.lexisnexis.com', envs), undefined);
});

test('empty placeholders and bad data are skipped', () => {
  const envs = [{ name: 'x', servers: [{ type: 'development', host: '' }, { type: 'production', host: 'example.com' }] }];
  assert.equal(typeFor('https://example.com/', envs), 'production');
  assert.equal(getEnvironmentServer('example.com', []), undefined);
  assert.equal(getEnvironmentServer('', envs), undefined);
});

test('a match carries the index of its own environment', () => {
  const envs = [
    project('New Environment', { production: 'one.test' }),
    project('New Environment', { production: 'two.test', development: 'dev.two.test' }),
  ];
  const match = getEnvironmentServer('two.test', envs);
  assert.equal(match.index, 1);
  assert.deepEqual(getServersAt(match.index, envs).map((s) => s.host), ['two.test', 'dev.two.test']);
});

test('built-in defaults behave', () => {
  assert.equal(typeFor('https://en.wikipedia.org/wiki/X', DEFAULT_ENVIRONMENTS), 'production');
  assert.equal(typeFor('https://test.wikipedia.org/wiki/X', DEFAULT_ENVIRONMENTS), 'development');
  assert.equal(typeFor('https://www.test.bbc.com/news', DEFAULT_ENVIRONMENTS), 'development');
  assert.equal(typeFor('https://www.bbc.com/news', DEFAULT_ENVIRONMENTS), 'production');
});

test('buildSwitchURL keeps path, query and hash', () => {
  assert.equal(
    buildSwitchURL('https://example.com/a/b?q=1#top', { host: 'localhost:3000' }),
    'http://localhost:3000/a/b?q=1#top',
  );
});

test('buildSwitchURL defaults to http and honours a configured scheme', () => {
  assert.equal(buildSwitchURL('https://a.test/p', 'stage.example.com'), 'http://stage.example.com/p');
  assert.equal(buildSwitchURL('http://a.test/p', { host: 'stage.example.com:8443', protocol: 'https' }), 'https://stage.example.com:8443/p');
  // Older saved data with the scheme or a slash still in the host string.
  assert.equal(buildSwitchURL('http://a.test/p', { host: 'https://example.com/' }), 'https://example.com/p');
  assert.equal(buildSwitchURL('http://a.test/foo?q=1', { host: 'www.google.com/' }), 'http://www.google.com/foo?q=1');
});

test('buildSwitchURL refuses an unusable host', () => {
  assert.throws(() => buildSwitchURL('http://a.test/', { host: '' }));
});
