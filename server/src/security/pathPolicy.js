import { HttpError } from '../utils/httpError.js';

export function normalizeRelativePath(pathname) {
  if (typeof pathname !== 'string' || pathname.length > 2048 || pathname.includes('\\') || /[\u0000-\u001f\u007f]/.test(pathname) || /%(?:2f|5c)/i.test(pathname)) {
    throw new HttpError(400, 'INVALID_GATEWAY_PATH', 'The gateway path is invalid');
  }
  let decoded = pathname;
  try {
    for (let i = 0; i < 3; i += 1) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    }
  } catch {
    throw new HttpError(400, 'INVALID_GATEWAY_PATH', 'The gateway path contains invalid encoding');
  }
  if (decoded.includes('\\') || /[\u0000-\u001f\u007f]/.test(decoded) || decoded.split('/').some((segment) => segment === '.' || segment === '..')) {
    throw new HttpError(400, 'INVALID_GATEWAY_PATH', 'Path traversal is not allowed');
  }
  return pathname.startsWith('/') ? pathname : `/${pathname}`;
}
