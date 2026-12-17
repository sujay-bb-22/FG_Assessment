import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { createEndpointSchema, updateEndpointSchema, listEndpointQuerySchema } from '../validators/endpoint.js';
import { createEndpoint, listEndpoints, getEndpoint, updateEndpoint, deleteEndpoint, rotateGatewayKey } from '../services/endpointService.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getEndpointAnalytics, getEndpointHealth } from '../services/analyticsService.js';
import { analyticsRangeSchema } from '../validators/telemetry.js';

export const endpointRoutes = Router();
endpointRoutes.use(authenticate);

endpointRoutes.get('/', asyncHandler(async (req, res) => {
  const query = listEndpointQuerySchema.parse(req.query);
  res.json({ data: await listEndpoints(req.user._id, query) });
}));

endpointRoutes.post('/', asyncHandler(async (req, res) => {
  const input = createEndpointSchema.parse(req.body);
  res.status(201).json({ data: await createEndpoint(req.user._id, input) });
}));

endpointRoutes.get('/:id', validateObjectId('id'), asyncHandler(async (req, res) => {
  res.json({ data: await getEndpoint(req.user._id, req.params.id) });
}));

endpointRoutes.patch('/:id', validateObjectId('id'), asyncHandler(async (req, res) => {
  const input = updateEndpointSchema.parse(req.body);
  res.json({ data: await updateEndpoint(req.user._id, req.params.id, input) });
}));

endpointRoutes.delete('/:id', validateObjectId('id'), asyncHandler(async (req, res) => {
  await deleteEndpoint(req.user._id, req.params.id);
  res.status(204).end();
}));

endpointRoutes.post('/:id/rotate-key', validateObjectId('id'), asyncHandler(async (req, res) => {
  res.json({ data: await rotateGatewayKey(req.user._id, req.params.id) });
}));

endpointRoutes.get('/:id/analytics', validateObjectId('id'), asyncHandler(async (req, res) => {
  await getEndpoint(req.user._id, req.params.id);
  const range = analyticsRangeSchema.parse(req.query);
  res.json({ data: await getEndpointAnalytics(req.user._id, req.params.id, { from: range.from ? new Date(range.from) : undefined, to: range.to ? new Date(range.to) : undefined }) });
}));

endpointRoutes.get('/:id/health', validateObjectId('id'), asyncHandler(async (req, res) => {
  const health = await getEndpointHealth(req.user._id, req.params.id);
  if (!health) throw new HttpError(404, 'ENDPOINT_NOT_FOUND', 'Endpoint was not found');
  res.json({ data: health });
}));

export function endpointNotFound() { throw new HttpError(404, 'ENDPOINT_NOT_FOUND', 'Endpoint was not found'); }
