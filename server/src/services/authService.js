import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

const JWT_ISSUER = 'flowgate';
const JWT_AUDIENCE = 'flowgate-dashboard';
export const normalizeEmail = (email) => email.trim().toLowerCase();
export const hashPassword = (password) => bcrypt.hash(password, 12);
export const verifyPassword = (password, passwordHash) => bcrypt.compare(password, passwordHash);

export function createAccessToken(userId) {
  return jwt.sign({}, env.JWT_SECRET, {
    subject: String(userId), issuer: JWT_ISSUER, audience: JWT_AUDIENCE,
    expiresIn: env.JWT_EXPIRES_IN, algorithm: 'HS256',
  });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'], issuer: JWT_ISSUER, audience: JWT_AUDIENCE });
}

export async function registerUser({ email, password }) {
  const normalizedEmail = normalizeEmail(email);
  if (await User.exists({ normalizedEmail })) throw new HttpError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists');
  const passwordHash = await hashPassword(password);
  try {
    return await User.create({ email: normalizedEmail, normalizedEmail, passwordHash });
  } catch (error) {
    if (error?.code === 11000) throw new HttpError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists');
    throw error;
  }
}

export async function authenticateUser({ email, password }) {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findOne({ normalizedEmail }).select('+passwordHash');
  const valid = user ? await verifyPassword(password, user.passwordHash) : await bcrypt.hash(password, 12).then(() => false);
  if (!user || !valid) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  return { user, token: createAccessToken(user.id) };
}
