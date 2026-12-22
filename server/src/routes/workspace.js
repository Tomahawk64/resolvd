const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { User, Lead } = require('../models');
const TEMPLATES = require('../templates');
const { PLANS, seatClass, entitlement } = require('../plans');
const { fail, wrap, str, isEmail, isId, password, auth, role, tenantOnly, manager, writable } = require('../util');

const FIELD_TYPES = ['text', 'textarea', 'number', 'currency', 'date', 'select'];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30);
const newKey = (prefix) => `${prefix}_${crypto.randomBytes(4).toString('hex')}`;

const view = (req) => {
  const t = req.tenant.toObject();
  delete t.leadSeq; delete t.assignSeq; delete t.subscriptionId;
  if (!['owner', 'admin'].includes(req.user.role)) delete t.formKey;
  return { user: req.user, workspace: t, plan: entitlement(req.tenant) };
};

router.get('/me', auth, (req, res) => res.json(req.tenant ? view(req) : { user: req.user }));
router.get('/templates', (_req, res) => res.json(Object.entries(TEMPLATES).map(([key, t]) => ({ key, ...t }))));
router.get('/plans', (_req, res) => res.json(PLANS));

function cleanStages(input, current) {
  if (!Array.isArray(input) || input.length < 2 || input.length > 12) fail(400, 'A pipeline needs 2 to 12 stages');
  const seen = new Set();
  const out = input.map((s) => {
    const label = str(s?.label, 40);
    if (!label) fail(400, 'Every stage needs a name');
    let key = current.some((c) => c.key === s.key) ? s.key : slug(label) || newKey('s');
    while (seen.has(key)) key = newKey('s');
    seen.add(key);
    return { key, label, color: /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#64748b', type: ['open', 'won', 'lost'].includes(s.type) ? s.type : 'open' };
  });
  if (out[0].type !== 'open') fail(400, 'The first stage must be an open stage');
  return out;
}
function cleanFields(input, current) {
  if (!Array.isArray(input) || input.length > 30) fail(400, 'You can define up to 30 fields');
  const seen = new Set();
  return input.map((f) => {
    const label = str(f?.label, 40);
    if (!label) fail(400, 'Every field needs a name');
    if (!FIELD_TYPES.includes(f.type)) fail(400, `Unknown field type for ${label}`);
    const options = f.type === 'select' ? [...new Set((Array.isArray(f.options) ? f.options : []).map((o) => str(o, 60)).filter(Boolean))].slice(0, 40) : [];
    if (f.type === 'select' && !options.length) fail(400, `${label} needs at least one choice`);
    let key = current.some((c) => c.key === f.key) ? f.key : `f_${slug(label)}`;
    while (seen.has(key)) key = newKey('f');
    seen.add(key);
    return { key, label, type: f.type, options, required: !!f.required, showInTable: !!f.showInTable };
  });
}

router.post('/onboarding', auth, role('owner'), writable, wrap(async (req, res) => {
  const t = req.tenant, tpl = Object.hasOwn(TEMPLATES, req.body.template) && TEMPLATES[req.body.template];
  if (!tpl) fail(400, 'Choose an industry');
  if (t.onboarded || (await Lead.exists({ tenant: t._id }))) fail(409, 'This workspace is already set up. Change it in Settings.');
  Object.assign(t, { template: req.body.template, stages: tpl.stages, fields: tpl.fields, sources: tpl.sources, roles: tpl.roles, leadNoun: tpl.leadNoun, currency: tpl.currency, valueField: tpl.valueField, onboarded: true });
  applySettings(t, req.body);
  await t.save();
  res.json(view(req));
}));

function applySettings(t, b) {
  if (b.name !== undefined) { const v = str(b.name, 80); if (v.length < 2) fail(400, 'Enter your company name'); t.name = v; }
  if (b.color !== undefined) { if (!/^#[0-9a-f]{6}$/i.test(b.color)) fail(400, 'Brand colour must be a hex value'); t.brand.color = b.color; }
  if (b.logo !== undefined) {
    if (b.logo !== '' && !(typeof b.logo === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.logo) && b.logo.length < 200_000)) fail(400, 'Logo must be a PNG, JPG or WebP under 140 KB');
    t.brand.logo = b.logo;
  }
  if (b.leadNoun !== undefined) t.leadNoun = str(b.leadNoun, 20) || 'Lead';
  if (b.roles !== undefined) t.roles = { generator: str(b.roles?.generator, 30) || 'Lead Generator', closer: str(b.roles?.closer, 30) || 'Closer' };
  if (b.currency !== undefined) { if (!['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD'].includes(b.currency)) fail(400, 'Unsupported currency'); t.currency = b.currency; }
  if (b.timezone !== undefined) {
    try { new Intl.DateTimeFormat('en', { timeZone: str(b.timezone, 60) || 'x' }); } catch { fail(400, 'Unknown time zone'); }
    t.timezone = str(b.timezone, 60);
  }
  if (b.leadPrefix !== undefined) { const p = str(b.leadPrefix, 5).toUpperCase(); if (!/^[A-Z0-9]{2,5}$/.test(p)) fail(400, 'ID prefix must be 2 to 5 letters or numbers'); t.leadPrefix = p; }
  if (b.sources !== undefined) { if (!Array.isArray(b.sources)) fail(400, 'Sources must be a list'); t.sources = [...new Set(b.sources.map((s) => str(s, 60)).filter(Boolean))].slice(0, 30); }
  if (b.valueField !== undefined) {
    const v = str(b.valueField, 40);
    const pool = Array.isArray(b.fields) ? null : t.fields; // if fields change in same call, trust it
    if (v && pool && !pool.some((f) => f.key === v && (f.type === 'currency' || f.type === 'number'))) fail(400, 'The value field must be a number or currency field');
    t.valueField = v;
  }
  if (b.autoAssign !== undefined) t.autoAssign = !!b.autoAssign;
  if (b.formEnabled !== undefined) {
    if (b.formEnabled && !entitlement(t).publicForm) fail(402, 'The web capture form is part of the Growth plan and above');
    t.formEnabled = !!b.formEnabled;
  }
}

router.put('/workspace', auth, tenantOnly, manager, writable, wrap(async (req, res) => {
  const t = req.tenant;
  applySettings(t, req.body);
  if (req.body.stages !== undefined) {
    const stages = cleanStages(req.body.stages, t.stages);
    const removed = t.stages.filter((s) => !stages.some((n) => n.key === s.key));
    for (const s of removed) {
      const n = await Lead.countDocuments({ tenant: t._id, stage: s.key });
      if (n) fail(409, `Move the ${n} record(s) out of "${s.label}" before removing it`);
    }
    t.stages = stages;
  }
  if (req.body.fields !== undefined) t.fields = cleanFields(req.body.fields, t.fields);
  await t.save();
  res.json(view(req));
}));

router.get('/team', auth, tenantOnly, wrap(async (req, res) => {
  const users = await User.find({ tenant: req.tenant._id }).sort({ createdAt: 1 });
  if (['owner', 'admin'].includes(req.user.role)) return res.json(users);
  res.json(users.map((u) => ({ _id: u._id, name: u.name, role: u.role, active: u.active })));
}));

async function assertSeat(tenant, role) {
  const plan = entitlement(tenant);
  const cls = seatClass(role);
  if (!cls) return;
  const roles = cls === 'admins' ? ['admin'] : ['generator', 'closer'];
  const used = await User.countDocuments({ tenant: tenant._id, active: true, role: { $in: roles } });
  const label = cls === 'admins' ? 'admin' : 'agent';
  if (used >= plan[cls]) fail(402, `Your ${plan.name} plan includes ${plan[cls]} ${label}s. Upgrade to add more.`);
}
const assignable = (actor) => (actor.role === 'owner' ? ['admin', 'generator', 'closer'] : ['generator', 'closer']);

router.post('/team', auth, tenantOnly, manager, writable, wrap(async (req, res) => {
  const name = str(req.body.name, 60), email = str(req.body.email, 254).toLowerCase(), r = req.body.role;
  if (name.length < 2) fail(400, 'Enter a name');
  if (!isEmail(email)) fail(400, 'Enter a valid email address');
  if (!assignable(req.user).includes(r)) fail(403, 'You cannot create that role');
  const pw = password(req.body.password);
  await assertSeat(req.tenant, r);
  if (await User.exists({ email })) fail(409, 'That email is already in use');
  res.status(201).json(await User.create({ tenant: req.tenant._id, name, email, role: r, passwordHash: await bcrypt.hash(pw, 12) }));
}));

router.put('/team/:id', auth, tenantOnly, manager, writable, wrap(async (req, res) => {
  const user = isId(req.params.id) && (await User.findOne({ _id: req.params.id, tenant: req.tenant._id }));
  if (!user) fail(404, 'User not found');
  if (user.role === 'owner' || String(user._id) === String(req.user._id)) fail(403, 'This account cannot be changed here');
  if (req.user.role === 'admin' && user.role === 'admin') fail(403, 'Only the owner can change an admin');
  const b = req.body;
  if (b.role !== undefined) { if (!assignable(req.user).includes(b.role)) fail(403, 'You cannot assign that role'); user.role = b.role; }
  if (b.name !== undefined) { const n = str(b.name, 60); if (n.length < 2) fail(400, 'Enter a name'); user.name = n; }
  if (b.active !== undefined) {
    if (b.active && !user.active) await assertSeat(req.tenant, user.role);
    user.active = !!b.active;
    if (!user.active) user.tokenVersion += 1;
  }
  if (b.password) { user.passwordHash = await bcrypt.hash(password(b.password), 12); user.tokenVersion += 1; }
  await user.save();
  res.json(user);
}));
module.exports = router;
