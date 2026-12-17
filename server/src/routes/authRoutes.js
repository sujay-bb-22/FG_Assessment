import { Router } from 'express';
import { registerSchema, loginSchema } from '../validators/auth.js';
import { authenticate } from '../middleware/authenticate.js';
import { authAttemptLimiter } from '../middleware/authAttemptLimiter.js';
import { registerUser, authenticateUser, createAccessToken } from '../services/authService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authRoutes = Router();

authRoutes.post('/register', authAttemptLimiter, asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body);
  const user = await registerUser(input);
  res.status(201).json({ data: { user, token: createAccessToken(user.id) } });
}));

authRoutes.post('/login', authAttemptLimiter, asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const { user, token } = await authenticateUser(input);
  res.json({ data: { user, token } });
}));

authRoutes.get('/me', authenticate, (req, res) => res.json({ data: { user: req.user } }));
