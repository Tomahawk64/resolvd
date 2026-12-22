require('dotenv').config({ quiet: true });
const crypto = require('crypto');

const production = process.env.NODE_ENV === 'production';
let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) {
  if (production) throw new Error('JWT_SECRET must be set to at least 32 characters in production');
  jwtSecret = crypto.randomBytes(32).toString('hex');
}
if (production && !process.env.MONGODB_URI) throw new Error('MONGODB_URI must be set in production');

const razorpay = {
  keyId: process.env.RAZORPAY_KEY_ID || '',
  keySecret: process.env.RAZORPAY_KEY_SECRET || '',
  webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  planIds: {
    starter: process.env.RAZORPAY_PLAN_STARTER || '',
    growth: process.env.RAZORPAY_PLAN_GROWTH || '',
    scale: process.env.RAZORPAY_PLAN_SCALE || '',
  },
};

module.exports = {
  production,
  jwtSecret,
  razorpay,
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/resolvd',
  trialDays: Number(process.env.TRIAL_DAYS) || 14,
  platformEmail: (process.env.PLATFORM_ADMIN_EMAIL || '').toLowerCase(),
  platformPassword: process.env.PLATFORM_ADMIN_PASSWORD || '',
};
