// Console for you, the seller: every customer workspace and its plan.
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { Tenant, User } = require('../models');
const { PLANS, entitlement } = require('../plans');
const { fail, wrap, str, isId, password, auth, role } = require('../util');

router.use(auth, role('platform'));

router.get('/tenants', wrap(async (_req, res) => {
  const [tenants, users] = await Promise.all([
    Tenant.find().sort({ createdAt: -1 }).lean(),
    User.aggregate([{ $match: { tenant: { $ne: null } } }, { $group: { _id: '$tenant', admins: { $sum: { $cond: [{ $and: ['$active', { $eq: ['$role', 'admin'] }] }, 1, 0] } }, agents: { $sum: { $cond: [{ $and: ['$active', { $in: ['$role', ['generator', 'closer']] }] }, 1, 0] } }, owner: { $max: { $cond: [{ $eq: ['$role', 'owner'] }, '$email', null] } } } }]),
  ]);
  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));
  const items = tenants.map((t) => ({
    _id: t._id, name: t.name, template: t.template, plan: t.plan, suspended: t.suspended, createdAt: t.createdAt,
    expires: t.plan === 'trial' ? t.trialEndsAt : t.paidUntil, active: entitlement(t).active,
    admins: byId[String(t._id)]?.admins || 0, agents: byId[String(t._id)]?.agents || 0, records: t.leadCount, owner: byId[String(t._id)]?.owner || '',
  }));
  const paying = items.filter((t) => t.plan !== 'trial' && t.active);
  res.json({ items, summary: { workspaces: items.length, paying: paying.length, trials: items.filter((t) => t.plan === 'trial' && t.active).length, mrr: paying.reduce((a, t) => a + (PLANS[t.plan]?.price || 0), 0) } });
}));

router.put('/tenants/:id', wrap(async (req, res) => {
  const t = isId(req.params.id) && (await Tenant.findById(req.params.id));
  if (!t) fail(404, 'Workspace not found');
  const b = req.body;
  if (b.suspended !== undefined) t.suspended = !!b.suspended;
  if (b.plan !== undefined) { if (!Object.hasOwn(PLANS, b.plan)) fail(400, 'Unknown plan'); t.plan = b.plan;
    // A plan granted by hand still needs an end date.
    if (b.plan !== 'trial' && !(t.paidUntil > new Date())) t.paidUntil = new Date(Date.now() + 30 * 864e5);
  }
  if (b.days !== undefined) {
    const days = Number(b.days);
    if (!Number.isInteger(days) || days < 1 || days > 3660) fail(400, 'Days must be 1 to 3660');
    const key = t.plan === 'trial' ? 'trialEndsAt' : 'paidUntil';
    t[key] = new Date(Math.max(Date.now(), +t[key] || 0) + days * 864e5);
  }
  await t.save();
  res.json({ ok: true });
}));

router.post('/tenants/:id/reset-owner', wrap(async (req, res) => {
  const owner = isId(req.params.id) && (await User.findOne({ tenant: req.params.id, role: 'owner' }));
  if (!owner) fail(404, 'Owner not found');
  owner.passwordHash = await bcrypt.hash(password(str(req.body.password, 72)), 12);
  owner.tokenVersion += 1;
  await owner.save();
  res.json({ ok: true });
}));
module.exports = router;
