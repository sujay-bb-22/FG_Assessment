import mongoose from 'mongoose';

const endpointMetricSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  endpointId: { type: mongoose.Schema.Types.ObjectId, ref: 'Endpoint', required: true },
  bucketStart: { type: Date, required: true },
  requestCount: { type: Number, default: 0, min: 0 },
  successCount: { type: Number, default: 0, min: 0 },
  errorCount: { type: Number, default: 0, min: 0 },
  totalDurationMs: { type: Number, default: 0, min: 0 },
  minDurationMs: { type: Number, default: 0, min: 0 },
  maxDurationMs: { type: Number, default: 0, min: 0 },
  expiresAt: { type: Date, required: true },
}, { versionKey: false });

endpointMetricSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
endpointMetricSchema.index({ endpointId: 1, bucketStart: 1 }, { unique: true });
endpointMetricSchema.index({ ownerId: 1, bucketStart: -1 });
export const EndpointMetric = mongoose.model('EndpointMetric', endpointMetricSchema);
