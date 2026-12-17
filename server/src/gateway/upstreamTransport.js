import http from 'node:http';
import https from 'node:https';
import { validateUpstreamUrl } from '../security/ipPolicy.js';
import { filterRequestHeaders } from '../security/headerPolicy.js';
import { HttpError } from '../utils/httpError.js';

export const MAX_UPSTREAM_RESPONSE_BYTES = 10 * 1024 * 1024;
export const UPSTREAM_TIMEOUT_MS = 10_000;

export async function sendUpstreamRequest({ baseUrl, relativePath, search, method, headers, body, signal, allowLoopback = false, timeoutMs = UPSTREAM_TIMEOUT_MS, maxResponseBytes = MAX_UPSTREAM_RESPONSE_BYTES, lookup }) {
  const { url: base, addresses } = await validateUpstreamUrl(baseUrl, { allowLoopback, lookup });
  const target = new URL(base.href);
  const basePath = target.pathname.replace(/\/$/, '');
  target.pathname = `${basePath}${relativePath === '/' ? '' : relativePath}` || '/';
  target.search = search || '';
  const transport = target.protocol === 'https:' ? https : http;
  const pinned = addresses[0];
  const requestHeaders = filterRequestHeaders(headers);
  if (body?.length) requestHeaders['content-length'] = String(body.length);
  requestHeaders['user-agent'] = 'FlowGate-Gateway/1.0';

  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    const request = transport.request(target, {
      method,
      headers: requestHeaders,
      lookup: (_hostname, options, callback) => {
        if (options?.all) callback(null, [pinned]);
        else callback(null, pinned.address, pinned.family);
      },
      timeout: timeoutMs,
      maxHeaderSize: 32 * 1024,
    }, (response) => {
      if (response.statusCode >= 300 && response.statusCode < 400) {
        response.destroy();
        return fail(new HttpError(502, 'UPSTREAM_REDIRECT_REJECTED', 'Upstream redirects are not followed'));
      }
      const chunks = [];
      let size = 0;
      response.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxResponseBytes) {
          response.destroy();
          fail(new HttpError(502, 'UPSTREAM_RESPONSE_TOO_LARGE', 'The upstream response exceeded the configured size limit'));
        } else chunks.push(chunk);
      });
      response.on('end', () => {
        if (settled) return;
        settled = true;
        resolve({ statusCode: response.statusCode || 502, headers: response.headers, body: Buffer.concat(chunks) });
      });
      response.on('error', fail);
    });
    request.on('timeout', () => request.destroy(Object.assign(new Error('Upstream timed out'), { code: 'ETIMEDOUT' })));
    request.on('error', (error) => {
      if (error.code === 'ETIMEDOUT' || error.code === 'ABORT_ERR') fail(Object.assign(new Error('Upstream request timed out or was cancelled'), { code: error.code }));
      else fail(Object.assign(new Error('Upstream request failed'), { code: error.code || 'UPSTREAM_ERROR' }));
    });
    if (signal) {
      if (signal.aborted) request.destroy(Object.assign(new Error('Request cancelled'), { code: 'ABORT_ERR' }));
      else signal.addEventListener('abort', () => request.destroy(Object.assign(new Error('Request cancelled'), { code: 'ABORT_ERR' })), { once: true });
    }
    if (body?.length) request.write(body);
    request.end();
  });
}
