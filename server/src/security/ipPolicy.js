import ipaddr from 'ipaddr.js';
import { HttpError } from '../utils/httpError.js';
import { normalizeRelativePath } from './pathPolicy.js';

export function isAllowedAddress(address, { allowLoopback = false } = {}) {
  let parsed;
  try { parsed = ipaddr.parse(address); } catch { return false; }
  if (parsed.kind() === 'ipv6' && parsed.isIPv4MappedAddress()) return false;
  const range = parsed.range();
  if (range === 'unicast') return true;
  return allowLoopback && range === 'loopback';
}

export async function resolveSafeAddresses(hostname, { lookup = (name, options) => import('node:dns/promises').then(({ lookup: dnsLookup }) => dnsLookup(name, options)), allowLoopback = false } = {}) {
  let records;
  try {
    const result = await lookup(hostname, { all: true, verbatim: true });
    records = Array.isArray(result) ? result : [result];
  } catch {
    throw new HttpError(400, 'UPSTREAM_DNS_FAILED', 'The configured upstream hostname could not be resolved');
  }
  if (!records.length || records.some((record) => !isAllowedAddress(record.address, { allowLoopback }))) {
    throw new HttpError(400, 'UNSAFE_UPSTREAM_ADDRESS', 'The upstream resolves to a restricted network address');
  }
  return records.map(({ address, family }) => ({ address, family }));
}

export async function validateUpstreamUrl(input, options = {}) {
  const allowLoopback = options.allowLoopback ?? false;
  const rawParts = String(input).match(/^[a-z][a-z\d+.-]*:\/\/([^/?#]*)([^?#]*)$/i);
  if (!rawParts || rawParts[1].includes('@')) throw new HttpError(400, 'INVALID_UPSTREAM_URL', 'Upstream URLs cannot contain credentials, query strings, or fragments');
  normalizeRelativePath(rawParts[2] || '/');
  let url;
  try { url = new URL(input); } catch { throw new HttpError(400, 'INVALID_UPSTREAM_URL', 'A valid upstream URL is required'); }
  const protocolAllowed = url.protocol === 'https:' || (allowLoopback && url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]', '::1'].includes(url.hostname));
  if (!protocolAllowed || url.username || url.password || url.search || url.hash || url.hostname.endsWith('.local')) {
    throw new HttpError(400, 'INVALID_UPSTREAM_URL', 'Upstream URLs must use HTTPS and cannot contain credentials, query strings, or fragments');
  }
  const records = await resolveSafeAddresses(url.hostname.replace(/^\[|\]$/g, ''), { ...options, allowLoopback });
  return { url, addresses: records };
}
