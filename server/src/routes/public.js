// The embeddable capture form each customer can put on their own website.
const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const { Tenant } = require('../models');
const { createLead } = require('../leads-service');
const { entitlement } = require('../plans');
const { fail, wrap, str } = require('../util');

const limiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many submissions. Please try later.' } });

async function open(key) {
  const t = /^[a-f0-9]{24}$/.test(key) && (await Tenant.findOne({ formKey: key }));
  const plan = t && entitlement(t);
  if (!t || !t.formEnabled || !plan.active || !plan.publicForm) fail(404, 'This form is not available');
  return t;
}
router.get('/forms/:key', wrap(async (req, res) => {
  const t = await open(req.params.key);
  res.json({ name: t.name, brand: t.brand, currency: t.currency, fields: t.fields.filter((f) => f.required || f.showInTable) });
}));
router.post('/forms/:key', limiter, wrap(async (req, res) => {
  const t = await open(req.params.key);
  if (str(req.body.website)) return res.status(201).json({ ok: true }); // honeypot
  if (!str(req.body.phone) && !str(req.body.email)) fail(400, 'Leave a phone number or an email address');
  const allowed = t.fields.filter((f) => f.required || f.showInTable);
  const custom = Object.fromEntries(allowed.map((f) => [f.key, str(req.body.custom?.[f.key], 2000)]));
  try {
    await createLead(t, { name: req.body.name, email: req.body.email, phone: req.body.phone, source: 'Web Form', custom }, { via: 'web form', checkRequired: false });
  } catch (err) {
    if (err.status === 402) fail(503, 'This form cannot take submissions right now');
    throw err;
  }
  req.app.get('notify')?.(String(t._id));
  res.status(201).json({ ok: true });
}));
module.exports = router;
