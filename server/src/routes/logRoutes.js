import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { logsQuerySchema } from '../validators/telemetry.js';
import { getRequestLog, listRequestLogs } from '../services/telemetryService.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const logRoutes = Router();
logRoutes.use(authenticate);
logRoutes.get('/', asyncHandler(async (req, res) => {
  const query = logsQuerySchema.parse(req.query);
  res.json({ data: await listRequestLogs(req.user._id, query) });
}));
logRoutes.get('/:id', validateObjectId('id'), asyncHandler(async (req, res) => {
  const item = await getRequestLog(req.user._id, req.params.id);
  if (!item) throw new HttpError(404, 'REQUEST_LOG_NOT_FOUND', 'Request log was not found');
  res.json({ data: item });
}));
