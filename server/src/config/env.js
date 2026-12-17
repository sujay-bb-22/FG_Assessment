import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { z } from 'zod';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../');
export const environmentFile = resolve(projectRoot, '.env');
const jwtExpirationSchema = z.string()
  .regex(/^[1-9]\d{0,3}[smhd]$/, 'must be a positive duration such as 15m or 1d')
  .refine((value) => {
    const amount = Number(value.slice(0, -1));
    const unit = value.at(-1);
    const seconds = amount * ({ s: 1, m: 60, h: 3600, d: 86400 }[unit]);
    return seconds <= 365 * 86400;
  }, 'must not exceed one year');
const clientOriginSchema = z.string().url().refine((value) => {
  const url = new URL(value);
  return ['http:', 'https:'].includes(url.protocol) && url.origin === value;
}, 'must be an HTTP(S) origin without a path');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string({ error: 'is required' }).trim().min(1, 'must not be empty'),
  JWT_SECRET: z.string({ error: 'is required' })
    .min(32, 'must contain at least 32 characters')
    .refine((value) => !/(replace-with|change-me|your-secret|example-secret)/i.test(value), 'must be a real secret, not a placeholder'),
  CLIENT_ORIGIN: clientOriginSchema.default('http://localhost:5173'),
  JWT_EXPIRES_IN: jwtExpirationSchema.default('15m'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export function parseEnvironment(input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues
      .map(({ path, message }) => `${path.join('.')}: ${message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}\nSet missing values in the repository-root .env file (copy server/.env.example) or in the process environment.`);
  }
  return Object.freeze(result.data);
}

export function loadEnvironment({ path = environmentFile, processEnv = process.env } = {}) {
  // Resolve from this module so root and server-local npm scripts load the same file.
  dotenv.config({ path, processEnv, quiet: true });
  return parseEnvironment(processEnv);
}

export const env = loadEnvironment();
