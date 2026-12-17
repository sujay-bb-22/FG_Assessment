import mongoose from 'mongoose';

const endpointSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  baseUrl: { type: String, required: true, trim: true, maxlength: 2048 },
  allowedMethods: { type: [{ type: String, enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] }], required: true, default: ['GET'] },
  gatewayKeyHash: { type: String, required: true, select: false },
  rateLimit: {
    capacity: { type: Number, min: 1, max: 100000, default: 60 },
    refillIntervalMs: { type: Number, min: 10, max: 86400000, default: 1000 },
  },
  circuitBreaker: {
    failureThreshold: { type: Number, min: 1, max: 100, default: 5 },
    openDurationMs: { type: Number, min: 1000, max: 3600000, default: 30000 },
    halfOpenProbes: { type: Number, min: 1, max: 20, default: 1 },
  },
  enabled: { type: Boolean, default: true },
}, {
  timestamps: true,
  toJSON: { transform(_doc, ret) { delete ret.gatewayKeyHash; delete ret.__v; return ret; } },
});

endpointSchema.index({ ownerId: 1, createdAt: -1 });
export const Endpoint = mongoose.model('Endpoint', endpointSchema);
