/**
 * Host parsing shared by the options page (cleaning up what the user
 * typed), the matcher, and the URL rewriter.
 *
 * A stored server is `{ type, host, protocol? }` where `host` is a
 * lowercase `hostname[:port]` and `protocol` is 'http' | 'https' when the
 * user typed one. Data saved by older versions holds the raw input string
 * in `host` (possibly with a scheme, a trailing slash, or capitals), so
 * every reader goes through parseServerInput() rather than trusting it.
 */

const SCHEME = /^([a-z][a-z0-9+.-]*):\/\//i;
// What a parsed hostname may look like: a name (international names
// arrive as punycode) or a bracketed IPv6 literal.
const HOSTNAME = /^(\[[0-9a-f:.]+\]|[a-z0-9_]([a-z0-9_.-]*[a-z0-9_])?\.?)$/;

/**
 * Parse something a user typed (or pasted) into a server field.
 *
 * @param {string} raw - e.g. "Example.com/", "https://stage.example.com:8443/app"
 * @returns {{host: string, protocol: ('http'|'https'|null), hadPath: boolean}|null}
 *   null when the input is empty or can't be read as a web host.
 */
export function parseServerInput(raw) {
  let input = String(raw ?? '').trim();
  if (!input) return null;

  let protocol = null;
  const scheme = input.match(SCHEME);
  if (scheme) {
    protocol = scheme[1].toLowerCase();
    if (protocol !== 'http' && protocol !== 'https') return null;
    input = input.slice(scheme[0].length);
  }

  // URL parsers differ on what they tolerate in a host (Chrome escapes a
  // space where others throw), so rule out the obvious junk first and
  // check the parsed hostname afterwards.
  if (/\s/.test(input)) return null;

  let url;
  try {
    url = new URL(`${protocol ?? 'http'}://${input}`);
  } catch {
    return null;
  }
  if (!HOSTNAME.test(url.hostname)) return null;

  // A bare "example.com:443" can only mean HTTPS.
  if (!protocol && url.port === '443') protocol = 'https';

  return {
    host: url.host, // lowercased, default port dropped
    protocol,
    hadPath: url.pathname !== '/' || url.search !== '' || url.hash !== '',
  };
}

/** Split a well-formed `hostname[:port]` (IPv6 literals included). */
export function splitHostPort(host) {
  const colon = host.lastIndexOf(':');
  if (colon === -1 || host.endsWith(']')) return { name: host, port: '' };
  return { name: host.slice(0, colon), port: host.slice(colon + 1) };
}

/** What to show in a server field for a stored server. */
export function displayServer(server) {
  const parsed = parseServerInput(server?.host);
  if (!parsed) return server?.host ?? '';
  const protocol = server.protocol ?? parsed.protocol;
  return protocol ? `${protocol}://${parsed.host}` : parsed.host;
}

export function isHttpUrl(url) {
  return typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'));
}
