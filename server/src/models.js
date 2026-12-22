const mongoose = require('mongoose');
const { Schema, model } = mongoose;
const Id = Schema.Types.ObjectId;

const stage = new Schema({ key: String, label: String, color: String, type: { type: String, enum: ['open', 'won', 'lost'], default: 'open' } }, { _id: false });
const field = new Schema({ key: String, label: String, type: { type: String }, options: [String], required: Boolean, showInTable: Boolean }, { _id: false });

const Tenant = model('Tenant', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  template: { type: String, default: 'debt' },
  onboarded: { type: Boolean, default: false },
  brand: { color: { type: String, default: '#4f46e5' }, logo: { type: String, default: '' } },
  leadNoun: { type: String, default: 'Lead' },
  roles: { generator: String, closer: String },
  currency: { type: String, default: 'USD' },
  timezone: { type: String, default: 'America/New_York' },
  valueField: { type: String, default: '' },
  leadPrefix: { type: String, default: 'LD' },
  stages: [stage],
  fields: [field],
  sources: [String],
  autoAssign: { type: Boolean, default: false },
  formKey: { type: String, unique: true, required: true },
  formEnabled: { type: Boolean, default: false },
  leadSeq: { type: Number, default: 0 },
  assignSeq: { type: Number, default: 0 },
  leadCount: { type: Number, default: 0 },
  plan: { type: String, default: 'trial' },
  trialEndsAt: Date,
  paidUntil: Date,
  subscriptionId: { type: String, index: true },
  pendingPlan: String,
  suspended: { type: Boolean, default: false },
}, { timestamps: true }));

const userSchema = new Schema({
  tenant: { type: Id, ref: 'Tenant', index: true },
  name: { type: String, required: true, trim: true, maxlength: 60 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['platform', 'owner', 'admin', 'generator', 'closer'], required: true },
  active: { type: Boolean, default: true },
  tokenVersion: { type: Number, default: 0 },
  lastLogin: Date,
}, { timestamps: true });
userSchema.set('toJSON', { transform: (_d, o) => { delete o.passwordHash; delete o.tokenVersion; return o; } });
const User = model('User', userSchema);

const leadSchema = new Schema({
  tenant: { type: Id, ref: 'Tenant', required: true },
  code: { type: String, required: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, trim: true, lowercase: true, default: '' },
  phone: { type: String, trim: true, default: '' },
  phoneKey: { type: String, default: '' },
  source: { type: String, default: '' },
  stage: { type: String, required: true },
  custom: { type: Schema.Types.Mixed, default: {} },
  assignedTo: { type: Id, ref: 'User', default: null },
  createdBy: { type: Id, ref: 'User', default: null },
  followUpAt: { type: Date, default: null },
  duplicateOf: { type: Id, ref: 'Lead', default: null },
  closedAt: { type: Date, default: null },
  activity: [{ _id: false, at: { type: Date, default: Date.now }, by: String, type: { type: String }, text: String }],
}, { timestamps: true, minimize: false });
leadSchema.index({ tenant: 1, createdAt: -1 });
leadSchema.index({ tenant: 1, code: 1 }, { unique: true });
leadSchema.index({ tenant: 1, phoneKey: 1 });
leadSchema.index({ tenant: 1, email: 1 });
const Lead = model('Lead', leadSchema);

const BillingEvent = model('BillingEvent', new Schema({
  eventId: { type: String, unique: true }, tenant: { type: Id, ref: 'Tenant' }, type: { type: String }, amount: Number,
}, { timestamps: true }));

module.exports = { Tenant, User, Lead, BillingEvent };
