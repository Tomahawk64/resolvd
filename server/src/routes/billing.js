const router = require('express').Router();
const crypto = require('crypto');
const config = require('../config');
const { Tenant, BillingEvent, User } = require('../models');
const { PLANS, PAID } = require('../plans');
const { fail, wrap, str, auth, role } = require('../util');

const enabled = () => !!(config.razorpay.keyId && config.razorpay.keySecret);
const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const PERIOD = 31 * 864e5, GRACE = 3 * 864e5;

async function razorpay(path, body) {
  const r = await fetch(`https://api.razorpay.com/v1/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64')}` },
    body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('Razorpay error', r.status, data?.error?.description); fail(502, 'The payment provider rejected the request'); }
  return data;
}

// A plan cannot be smaller than what the workspace already uses.
async function assertFits(tenant, key) {
  const plan = PLANS[key];
  const admins = await User.countDocuments({ tenant: tenant._id, active: true, role: 'admin' });
  const agents = await User.countDocuments({ tenant: tenant._id, active: true, role: { $in: ['generator', 'closer'] } });
  if (admins > plan.admins) fail(409, `${plan.name} includes ${plan.admins} admins and you have ${admins}. Deactivate some first.`);
  if (agents > plan.agents) fail(409, `${plan.name} includes ${plan.agents} agents and you have ${agents}. Deactivate some first.`);
  if (tenant.leadCount > plan.leads) fail(409, `${plan.name} holds ${plan.leads} records and you have ${tenant.leadCount}.`);
}

router.get('/status', auth, role('owner', 'admin'), wrap(async (req, res) => {
  const history = await BillingEvent.find({ tenant: req.tenant._id }).sort({ createdAt: -1 }).limit(12).select('type amount createdAt');
  res.json({ enabled: enabled(), keyId: config.razorpay.keyId, subscribed: !!req.tenant.subscriptionId, history });
}));

router.post('/subscribe', auth, role('owner'), wrap(async (req, res) => {
  const plan = str(req.body.plan);
  if (!PAID.includes(plan)) fail(400, 'Choose a plan');
  if (!enabled() || !config.razorpay.planIds[plan]) fail(503, 'Online payment is not set up yet. Contact support to upgrade.');
  if (req.tenant.suspended) fail(402, 'This workspace has been suspended');
  if (req.tenant.subscriptionId) fail(409, 'Cancel your current subscription before starting another');
  await assertFits(req.tenant, plan);
  const sub = await razorpay('subscriptions', { plan_id: config.razorpay.planIds[plan], total_count: 120, customer_notify: 1, notes: { tenant: String(req.tenant._id), plan } });
  await Tenant.updateOne({ _id: req.tenant._id }, { $set: { pendingPlan: `${sub.id}:${plan}` } });
  res.json({ subscriptionId: sub.id, keyId: config.razorpay.keyId });
}));

router.post('/verify', auth, role('owner'), wrap(async (req, res) => {
  const pay = str(req.body.razorpay_payment_id), sub = str(req.body.razorpay_subscription_id), sig = str(req.body.razorpay_signature);
  const [pendingSub, plan] = (req.tenant.pendingPlan || '').split(':');
  if (!enabled() || !pay || sub !== pendingSub || !same(sig, hmac(config.razorpay.keySecret, `${pay}|${sub}`))) fail(400, 'Payment could not be verified');
  await Tenant.updateOne({ _id: req.tenant._id }, { $set: { plan, subscriptionId: sub, paidUntil: new Date(Date.now() + PERIOD + GRACE) }, $unset: { pendingPlan: 1 } });
  res.json({ ok: true });
}));

router.post('/cancel', auth, role('owner'), wrap(async (req, res) => {
  if (!req.tenant.subscriptionId) fail(400, 'There is no active subscription');
  await razorpay(`subscriptions/${encodeURIComponent(req.tenant.subscriptionId)}/cancel`, { cancel_at_cycle_end: 1 });
  await Tenant.updateOne({ _id: req.tenant._id }, { $unset: { subscriptionId: 1 } });
  res.json({ ok: true, until: req.tenant.paidUntil });
}));

// Mounted with a raw body parser: the signature covers the exact bytes received.
const webhook = wrap(async (req, res) => {
  const sig = String(req.headers['x-razorpay-signature'] || '');
  if (!config.razorpay.webhookSecret || !Buffer.isBuffer(req.body) || !same(sig, hmac(config.razorpay.webhookSecret, req.body))) fail(400, 'Bad signature');
  const event = JSON.parse(req.body.toString('utf8'));
  const sub = event.payload?.subscription?.entity;
  if (!sub?.id) return res.json({ ok: true });
  const [notedTenant, plan] = [sub.notes?.tenant, sub.notes?.plan];
  const tenant = (await Tenant.findOne({ subscriptionId: sub.id })) || (/^[a-f0-9]{24}$/.test(notedTenant) ? await Tenant.findById(notedTenant) : null);
  if (!tenant) return res.json({ ok: true });
  const eventId = String(req.headers['x-razorpay-event-id'] || hmac('event', req.body));
  if (await BillingEvent.exists({ eventId })) return res.json({ ok: true, duplicate: true });

  if (['subscription.activated', 'subscription.charged'].includes(event.event) && PAID.includes(plan)) {
    const until = sub.current_end ? new Date(sub.current_end * 1000 + GRACE) : new Date(Date.now() + PERIOD + GRACE);
    tenant.plan = plan; tenant.subscriptionId = sub.id; tenant.pendingPlan = undefined;
    if (!tenant.paidUntil || until > tenant.paidUntil) tenant.paidUntil = until;
  } else if (['subscription.cancelled', 'subscription.halted', 'subscription.completed'].includes(event.event) && tenant.subscriptionId === sub.id) {
    tenant.subscriptionId = undefined; // access runs out at paidUntil
  }
  await tenant.save();
  await BillingEvent.create({ eventId, tenant: tenant._id, type: event.event, amount: (event.payload?.payment?.entity?.amount || 0) / 100 }).catch((e) => { if (e.code !== 11000) throw e; });
  res.json({ ok: true });
});
module.exports = { router, webhook };
