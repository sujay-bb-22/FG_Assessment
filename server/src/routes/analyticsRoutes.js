import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { analyticsRangeSchema } from '../validators/telemetry.js';
import { getOverview } from '../services/analyticsService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const analyticsRoutes = Router();
analyticsRoutes.use(authenticate);
analyticsRoutes.get('/overview', asyncHandler(async (req, res) => {
  const range = analyticsRangeSchema.parse(req.query);
  res.json({ data: await getOverview(req.user._id, { from: range.from ? new Date(range.from) : undefined, to: range.to ? new Date(range.to) : undefined }) });
}));
