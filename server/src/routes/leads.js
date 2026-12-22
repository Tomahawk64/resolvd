const router = require('express').Router();
const { Lead, User, Tenant } = require('../models');
const { createLead, cleanCustom, contact, findDuplicate } = require('../leads-service');
const { parseCsv, toCsv } = require('../csv');
const { entitlement } = require('../plans');
const { fail, wrap, str, isId, auth, tenantOnly, manager, writable } = require('../util');
const { startOfDay } = require('../time');

router.use(auth, tenantOnly);
const isManager = (u) => u.role === 'owner' || u.role === 'admin';

// The single place that decides which records a user may see.
function scope(req) {
  const q = { tenant: req.tenant._id };
  if (req.user.role === 'generator') q.createdBy = req.user._id;
  if (req.user.role === 'closer') q.assignedTo = req.user._id;
  return q;
}
function filters(req) {
  const q = scope(req), p = req.query, and = [];
  const s = str(p.search, 80);
  if (s) {
    const rx = new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    and.push({ $or: [{ name: rx }, { email: rx }, { phone: rx }, { code: rx }] });
  }
  if (str(p.stage)) and.push({ stage: str(p.stage) });
  if (str(p.source)) and.push({ source: str(p.source) });
  if (p.assignedTo === 'none') and.push({ assignedTo: null });
  else if (isId(p.assignedTo)) and.push({ assignedTo: p.assignedTo });
  if (p.duplicates === 'true') and.push({ duplicateOf: { $ne: null } });
  if (p.due === 'true') and.push({ followUpAt: { $ne: null, $lt: new Date(+startOfDay(req.tenant.timezone) + 864e5) }, closedAt: null });
  if (and.length) q.$and = and;
  return q;
}
async function findLead(req) {
  const lead = isId(req.params.id) && (await Lead.findOne({ ...scope(req), _id: req.params.id }));
  if (!lead) fail(404, 'Record not found');
  return lead;
}
const notify = (req) => req.app.get('notify')?.(String(req.tenant._id));
const present = (q) => q.populate('assignedTo', 'name').populate('createdBy', 'name').populate('duplicateOf', 'code name');
// Do not reveal another user's record to someone who cannot see it.
function redact(req, lead) {
  const o = lead.toObject ? lead.toObject() : lead;
  if (o.duplicateOf && !isManager(req.user)) o.duplicateOf = { code: 'another record' };
  return o;
}

router.get('/', wrap(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 200);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const q = filters(req);
  const [items, total] = await Promise.all([
    present(Lead.find(q).select('-activity').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)).lean(),
    Lead.countDocuments(q),
  ]);
  res.json({ items: items.map((l) => redact(req, l)), total, page, pages: Math.max(Math.ceil(total / limit), 1) });
}));

router.get('/export', wrap(async (req, res) => {
  if (!isManager(req.user)) fail(403, 'Only owners and admins can export');
  const t = req.tenant;
  const items = await present(Lead.find(filters(req)).select('-activity').sort({ createdAt: -1 })).lean();
  const label = (k) => t.stages.find((s) => s.key === k)?.label || k;
  const head = ['ID', 'Name', 'Email', 'Phone', 'Source', 'Stage', ...t.fields.map((f) => f.label), 'Assigned to', 'Created by', 'Created at', 'Follow-up at', 'Duplicate of'];
  const rows = items.map((l) => [l.code, l.name, l.email, l.phone, l.source, label(l.stage), ...t.fields.map((f) => l.custom?.[f.key]), l.assignedTo?.name, l.createdBy?.name, l.createdAt.toISOString(), l.followUpAt?.toISOString(), l.duplicateOf?.code]);
  res.type('text/csv').attachment('export.csv').send('\uFEFF' + toCsv([head, ...rows]));
}));

router.post('/import', manager, writable, wrap(async (req, res) => {
  if (typeof req.body.csv !== 'string' || !req.body.csv.trim()) fail(400, 'Choose a CSV file');
  const rows = parseCsv(req.body.csv);
  if (rows.length < 2) fail(400, 'The file has no data rows');
  if (rows.length > 2001) fail(400, 'Import up to 2000 rows at a time');
  const t = req.tenant;
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name) => head.indexOf(name.toLowerCase());
  if (col('name') < 0) fail(400, 'The file needs a "Name" column');
  let imported = 0; const errors = [];
  for (let i = 1; i < rows.length; i++) {
    const get = (n) => (col(n) >= 0 ? (rows[i][col(n)] || '').trim() : '');
    const custom = {};
    for (const f of t.fields) if (get(f.label)) custom[f.key] = get(f.label);
    const stage = t.stages.find((s) => s.label.toLowerCase() === get('stage').toLowerCase())?.key;
    try {
      await createLead(t, { name: get('name'), email: get('email'), phone: get('phone'), source: get('source'), stage, custom }, { user: req.user, via: 'CSV import', checkRequired: false });
      imported++;
    } catch (err) {
      if (!err.status) throw err;
      errors.push({ row: i + 1, message: err.message });
      if (err.status === 402) break;
    }
  }
  notify(req);
  res.json({ imported, failed: errors.length, errors: errors.slice(0, 20) });
}));

router.post('/', writable, wrap(async (req, res) => {
  const lead = await createLead(req.tenant, req.body || {}, { user: req.user });
  // A closer only sees records assigned to them, so keep what they add.
  if (req.user.role === 'closer') { lead.assignedTo = req.user._id; await lead.save(); }
  notify(req);
  res.status(201).json(redact(req, await present(Lead.findById(lead._id))));
}));

router.get('/:id', wrap(async (req, res) => {
  const lead = await findLead(req);
  res.json(redact(req, await present(Lead.findById(lead._id))));
}));

router.put('/:id', writable, wrap(async (req, res) => {
  const lead = await findLead(req), t = req.tenant, b = req.body || {};
  const log = (type, text) => lead.activity.push({ by: req.user.name, type, text });
  if (['name', 'email', 'phone', 'source'].some((k) => b[k] !== undefined)) {
    const next = contact(b, lead);
    const changed = ['name', 'email', 'phone', 'source'].filter((k) => next[k] !== (lead[k] || ''));
    if (changed.length) {
      Object.assign(lead, next);
      lead.duplicateOf = (await findDuplicate(t._id, next, lead._id))?._id || null;
      log('edit', `Updated ${changed.join(', ')}`);
    }
  }
  if (b.custom !== undefined) {
    const next = cleanCustom(t, b.custom, { partial: true, existing: lead.custom });
    const changed = t.fields.filter((f) => next[f.key] !== lead.custom?.[f.key]);
    if (changed.length) { lead.custom = next; lead.markModified('custom'); log('edit', `Updated ${changed.map((f) => f.label).join(', ')}`); }
  }
  if (b.stage !== undefined && b.stage !== lead.stage) {
    const s = t.stages.find((x) => x.key === b.stage);
    if (!s) fail(400, 'Unknown stage');
    lead.stage = s.key;
    lead.closedAt = s.type === 'open' ? null : new Date();
    log('stage', `Moved to ${s.label}`);
  }
  if (b.followUpAt !== undefined) {
    const d = b.followUpAt ? new Date(str(b.followUpAt, 40)) : null;
    if (d && Number.isNaN(+d)) fail(400, 'Invalid follow-up date');
    if (+d !== +lead.followUpAt) { lead.followUpAt = d; log('followup', d ? 'Scheduled a follow-up' : 'Cleared the follow-up'); }
  }
  if (b.assignedTo !== undefined && String(b.assignedTo || '') !== String(lead.assignedTo || '')) {
    if (!isManager(req.user) && req.user.role !== 'generator') fail(403, 'You cannot reassign records');
    let who = null;
    if (b.assignedTo) {
      who = isId(b.assignedTo) && (await User.findOne({ _id: b.assignedTo, tenant: t._id, active: true, role: { $in: ['closer', 'admin', 'owner'] } }));
      if (!who) fail(400, 'Choose an active team member');
    }
    lead.assignedTo = who?._id || null;
    log('assign', who ? `Assigned to ${who.name}` : 'Unassigned');
  }
  const note = str(b.note, 2000);
  if (note) log('note', note);
  if (lead.activity.length > 300) lead.activity.splice(0, lead.activity.length - 300);
  await lead.save();
  notify(req);
  res.json(redact(req, await present(Lead.findById(lead._id))));
}));

router.delete('/:id', manager, writable, wrap(async (req, res) => {
  const lead = await findLead(req);
  await lead.deleteOne();
  await Lead.updateMany({ tenant: req.tenant._id, duplicateOf: lead._id }, { duplicateOf: null });
  await Tenant.updateOne({ _id: req.tenant._id, leadCount: { $gt: 0 } }, { $inc: { leadCount: -1 } });
  notify(req);
  res.status(204).end();
}));

module.exports = router;
module.exports.scope = scope;
