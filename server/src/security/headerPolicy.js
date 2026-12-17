const REQUEST_HEADERS = new Set(['accept', 'accept-encoding', 'content-type', 'accept-language', 'if-none-match', 'if-modified-since']);
const RESPONSE_HEADERS = new Set(['content-type', 'content-encoding', 'content-language', 'content-range', 'accept-ranges', 'cache-control', 'etag', 'last-modified', 'expires', 'retry-after', 'content-disposition']);

export function filterRequestHeaders(headers = {}) {
  const filtered = {};
  for (const [name, value] of Object.entries(headers)) {
    if (REQUEST_HEADERS.has(name.toLowerCase()) && typeof value === 'string') filtered[name.toLowerCase()] = value;
  }
  return filtered;
}

export function filterResponseHeaders(headers = {}) {
  const filtered = {};
  for (const [name, value] of Object.entries(headers)) {
    if (RESPONSE_HEADERS.has(name.toLowerCase()) && (typeof value === 'string' || Array.isArray(value))) filtered[name.toLowerCase()] = value;
  }
  return filtered;
}
