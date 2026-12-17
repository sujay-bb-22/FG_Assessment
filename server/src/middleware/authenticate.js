import { verifyAccessToken } from '../services/authService.js';
import { User } from '../models/User.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.get('authorization');
  const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(header || '');
  if (!match) throw new HttpError(401, 'AUTHENTICATION_REQUIRED', 'A valid bearer token is required');
  let claims;
  try { claims = verifyAccessToken(match[1]); } catch { throw new HttpError(401, 'INVALID_TOKEN', 'The access token is invalid or expired'); }
  const user = await User.findById(claims.sub);
  if (!user) throw new HttpError(401, 'INVALID_TOKEN', 'The access token is invalid or expired');
  req.user = user;
  next();
});
