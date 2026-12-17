import { z } from 'zod';

const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const endpointFields = {
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional(),
  baseUrl: z.string().trim().min(1).max(2048),
  allowedMethods: z.array(z.enum(methods)).min(1).max(methods.length).transform((value) => [...new Set(value)]),
  rateLimit: z.object({
    capacity: z.number().int().min(1).max(100000),
    refillIntervalMs: z.number().int().min(10).max(86400000),
  }).optional(),
  circuitBreaker: z.object({
    failureThreshold: z.number().int().min(1).max(100),
    openDurationMs: z.number().int().min(1000).max(3600000),
    halfOpenProbes: z.number().int().min(1).max(20),
  }).optional(),
  enabled: z.boolean().optional(),
};

export const createEndpointSchema = z.object({ ...endpointFields, rateLimit: endpointFields.rateLimit.default({ capacity: 60, refillIntervalMs: 1000 }), circuitBreaker: endpointFields.circuitBreaker.default({ failureThreshold: 5, openDurationMs: 30000, halfOpenProbes: 1 }) });
export const updateEndpointSchema = z.object({
  name: endpointFields.name.optional(),
  description: endpointFields.description,
  baseUrl: endpointFields.baseUrl.optional(),
  allowedMethods: endpointFields.allowedMethods.optional(),
  rateLimit: endpointFields.rateLimit,
  circuitBreaker: endpointFields.circuitBreaker,
  enabled: endpointFields.enabled,
}).refine((value) => Object.keys(value).length > 0, 'At least one field must be supplied');

export const listEndpointQuerySchema = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(50) });
