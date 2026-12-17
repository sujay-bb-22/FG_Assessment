import { z } from 'zod';

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export const logsQuerySchema = paginationSchema.extend({
  endpointId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']).optional(),
  statusCode: z.coerce.number().int().min(100).max(599).optional(),
  outcome: z.enum(['success', 'upstream_error', 'timeout', 'rate_limited', 'circuit_open', 'gateway_error']).optional(),
  search: z.string().trim().max(100).optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
}).refine((query) => {
  const now = Date.now();
  const from = query.from ? new Date(query.from).getTime() : null;
  const to = query.to ? new Date(query.to).getTime() : null;
  return (!from || now - from <= 30 * 24 * 60 * 60 * 1000) && (!to || to <= now + 60_000) && (!from || !to || from <= to);
}, 'time range must be ordered, at most 30 days, and not in the future');

export const analyticsRangeSchema = z.object({
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
}).refine((range) => {
  const now = Date.now();
  const from = range.from ? new Date(range.from).getTime() : null;
  const to = range.to ? new Date(range.to).getTime() : null;
  return (!from || now - from <= 180 * 24 * 60 * 60 * 1000) && (!to || to <= now + 60_000) && (!from || !to || from <= to);
}, 'time range must be ordered, at most 180 days, and not in the future');
