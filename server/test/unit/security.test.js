import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedAddress, resolveSafeAddresses, validateUpstreamUrl } from '../../src/security/ipPolicy.js';
import { normalizeRelativePath } from '../../src/security/pathPolicy.js';
import { filterRequestHeaders, filterResponseHeaders } from '../../src/security/headerPolicy.js';

test('IP policy rejects local, private, link-local, mapped, and reserved destinations', () => {
  for (const address of ['127.0.0.1', '10.0.0.1', '172.16.1.2', '192.168.1.1', '169.254.169.254', '192.0.2.1', '198.51.100.1', '203.0.113.1', '240.0.0.1', '255.255.255.255', '0.0.0.0', '::1', 'fc00::1', 'fe80::1', '2001:db8::1', '::ffff:192.168.1.1', '224.0.0.1']) {
    assert.equal(isAllowedAddress(address), false, address);
  }
  assert.equal(isAllowedAddress('8.8.8.8'), true);
  assert.equal(isAllowedAddress('::1', { allowLoopback: true }), true);
});

test('DNS policy rejects mixed public and private answers and resolver failures', async () => {
  await assert.rejects(resolveSafeAddresses('upstream.example', { lookup: async () => [{ address: '8.8.8.8', family: 4 }, { address: '10.0.0.1', family: 4 }] }), { code: 'UNSAFE_UPSTREAM_ADDRESS' });
  await assert.rejects(resolveSafeAddresses('upstream.example', { lookup: async () => { throw new Error('dns'); } }), { code: 'UPSTREAM_DNS_FAILED' });
});

test('upstream requests re-resolve and reject a DNS rebinding to a private address', async () => {
  const { sendUpstreamRequest } = await import('../../src/gateway/upstreamTransport.js');
  let resolution = [{ address: '8.8.8.8', family: 4 }];
  const lookup = async () => resolution;
  await validateUpstreamUrl('https://service.example/api', { lookup });
  resolution = [{ address: '127.0.0.1', family: 4 }];
  await assert.rejects(sendUpstreamRequest({ baseUrl: 'https://service.example/api', relativePath: '/users', search: '', method: 'GET', lookup }), { code: 'UNSAFE_UPSTREAM_ADDRESS' });
});

test('upstream URL policy requires HTTPS and rejects credentials and fragments', async () => {
  const lookup = async () => [{ address: '8.8.8.8', family: 4 }];
  await assert.rejects(validateUpstreamUrl('http://example.com', { lookup }), { code: 'INVALID_UPSTREAM_URL' });
  await assert.rejects(validateUpstreamUrl('https://user:pass@example.com', { lookup }), { code: 'INVALID_UPSTREAM_URL' });
  await assert.rejects(validateUpstreamUrl('https://@example.com', { lookup }), { code: 'INVALID_UPSTREAM_URL' });
  await assert.rejects(validateUpstreamUrl('https://example.com?', { lookup }), { code: 'INVALID_UPSTREAM_URL' });
  await assert.rejects(validateUpstreamUrl('https://example.com/path#fragment', { lookup }), { code: 'INVALID_UPSTREAM_URL' });
  await assert.rejects(validateUpstreamUrl('https://example.com/%2e%2e/private', { lookup }), { code: 'INVALID_GATEWAY_PATH' });
});

test('path policy rejects traversal, encoded separators, controls, and malformed encoding', () => {
  for (const path of ['/../secret', '/%2e%2e/secret', '/%252e%252e/secret', '/a%2fb', '/a%5cb', '/bad%zz', '/line\nbreak']) {
    assert.throws(() => normalizeRelativePath(path), { code: 'INVALID_GATEWAY_PATH' }, path);
  }
  assert.equal(normalizeRelativePath('users/42'), '/users/42');
});

test('header policies keep only explicitly safe fields', () => {
  assert.deepEqual(filterRequestHeaders({ Accept: 'application/json', Authorization: 'Bearer secret', Cookie: 'sid=x', 'X-FlowGate-Key': 'key', Host: 'evil', 'Content-Type': 'application/json' }), {
    accept: 'application/json', 'content-type': 'application/json',
  });
  assert.deepEqual(filterResponseHeaders({ 'content-type': 'application/json', 'content-encoding': 'gzip', 'set-cookie': ['secret'], location: 'http://private', 'cache-control': 'no-store' }), {
    'content-type': 'application/json', 'content-encoding': 'gzip', 'cache-control': 'no-store',
  });
});
