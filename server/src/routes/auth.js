const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { rateLimit } = require('express-rate-limit');
const { Tenant, User } = require('../models');
const config = require('../config');
const TEMPLATES = require('../templates');
const { fail, wrap, str, isEmail, password, sign, auth } = require('../util');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: config.production ? 20 : 1000, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts. Try again in 15 minutes.' } });
const DUMMY = bcrypt.hashSync('not-a-real-password', 12);

router.post('/signup', limiter, wrap(async (req, res) => {
  const company = str(req.body.company, 80), name = str(req.body.name, 60), email = str(req.body.email, 254).toLowerCase();
  if (company.length < 2) fail(400, 'Enter your company name');
  if (name.length < 2) fail(400, 'Enter your name');
  if (!isEmail(email)) fail(400, 'Enter a valid email address');
  const pw = password(req.body.password);
  if (await User.exists({ email })) fail(409, 'An account with this email already exists');
  const t = TEMPLATES.debt;
  const tenant = await Tenant.create({
    name: company, template: 'debt', roles: t.roles, stages: t.stages, fields: t.fields, sources: t.sources,
    leadNoun: t.leadNoun, currency: t.currency, valueField: t.valueField,
    leadPrefix: company.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'LD',
    formKey: crypto.randomBytes(12).toString('hex'),
    trialEndsAt: new Date(Date.now() + config.trialDays * 864e5),
  });
  try {
    const user = await User.create({ tenant: tenant._id, name, email, role: 'owner', passwordHash: await bcrypt.hash(pw, 12) });
    res.status(201).json({ token: sign(user) });
  } catch (err) {
    await tenant.deleteOne();
    if (err.code === 11000) fail(409, 'An account with this email already exists');
    throw err;
  }
}));

router.post('/login', limiter, wrap(async (req, res) => {
  const email = str(req.body.email, 254).toLowerCase();
  const pw = typeof req.body.password === 'string' ? req.body.password : '';
  const user = email && (await User.findOne({ email }).select('+passwordHash'));
  const ok = await bcrypt.compare(pw, user ? user.passwordHash : DUMMY);
  if (!user || !ok || !user.active) fail(401, 'Email or password is incorrect');
  user.lastLogin = new Date();
  await user.save();
  res.json({ token: sign(user) });
}));

router.put('/password', limiter, auth, wrap(async (req, res) => {
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(String(req.body.current || ''), user.passwordHash))) fail(400, 'Current password is incorrect');
  user.passwordHash = await bcrypt.hash(password(req.body.next), 12);
  user.tokenVersion += 1;
  await user.save();
  res.json({ token: sign(user) });
}));
module.exports = router;
