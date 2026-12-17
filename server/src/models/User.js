import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  normalizedEmail: { type: String, required: true, unique: true, index: true },
  passwordHash: { type: String, required: true, select: false },
}, {
  timestamps: true,
  toJSON: { transform(_doc, ret) { delete ret.passwordHash; delete ret.normalizedEmail; delete ret.__v; return ret; } },
});

export const User = mongoose.model('User', userSchema);
