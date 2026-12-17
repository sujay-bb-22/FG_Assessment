import mongoose from 'mongoose';

const requestLogSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  endpointId: { type: mongoose.Schema.Types.ObjectId, ref: 'Endpoint', required: true },
  requestId: { type: String, required: true },
  method: { type: String, required: true, maxlength: 10 },
  relativePath: { type: String, required: true, maxlength: 512 },
  statusCode: { type: Number, min: 100, max: 599, default: null },
  durationMs: { type: Number, min: 0, required: true },
  outcome: { type: String, enum: ['success', 'upstream_error', 'timeout', 'rate_limited', 'circuit_open', 'gateway_error'], required: true },
  errorCode: { type: String, maxlength: 64, default: null },
  timestamp: { type: Date, required: true, default: Date.now },
  expiresAt: { type: Date, required: true },
}, { versionKey: false });

requestLogSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
requestLogSchema.index({ ownerId: 1, timestamp: -1 });
requestLogSchema.index({ ownerId: 1, endpointId: 1, timestamp: -1 });
requestLogSchema.index({ ownerId: 1, outcome: 1, timestamp: -1 });
export const RequestLog = mongoose.model('RequestLog', requestLogSchema);
