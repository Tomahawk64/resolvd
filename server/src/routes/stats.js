const router = require('express').Router();
const { Lead, User } = require('../models');
const { scope } = require('./leads');
const { startOfDay, dayKey } = require('../time');
const { wrap, auth, tenantOnly } = require('../util');

const DAYS = 30;

router.get('/', auth, tenantOnly, wrap(async (req, res) => {
  const t = req.tenant, q = scope(req), zone = t.timezone, today = startOfDay(zone);
  const from = new Date(+today - (DAYS - 1) * 864e5);
  const wonKeys = t.stages.filter((s) => s.type === 'won').map((s) => s.key);
  const lostKeys = t.stages.filter((s) => s.type === 'lost').map((s) => s.key);
  // The field whose sum is the "won value" (e.g. total enrolled debt).
  const vf = t.valueField || t.fields.find((f) => f.type === 'currency')?.key || null;
  const vpath = vf ? `$custom.${vf}` : null;
  const wonExpr = { $in: ['$stage', wonKeys] };
  const valExpr = vpath ? { $cond: [{ $and: [wonExpr, { $isNumber: vpath }] }, vpath, 0] } : { $literal: 0 };

  const [byStage, bySource, daily, total, newToday, due, unassigned, duplicates, byOwner, agg] = await Promise.all([
    Lead.aggregate([{ $match: q }, { $group: { _id: '$stage', n: { $sum: 1 } } }]),
    Lead.aggregate([{ $match: q }, { $group: { _id: '$source', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 8 }]),
    Lead.aggregate([{ $match: { ...q, createdAt: { $gte: from } } }, { $group: { _id: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: zone } }, n: { $sum: 1 } } }]),
    Lead.countDocuments(q),
    Lead.countDocuments({ ...q, createdAt: { $gte: today } }),
    Lead.countDocuments({ ...q, closedAt: null, followUpAt: { $ne: null, $lt: new Date(+today + 864e5) } }),
    Lead.countDocuments({ ...q, assignedTo: q.assignedTo || null, closedAt: null }),
    Lead.countDocuments({ ...q, duplicateOf: { $ne: null } }),
    Lead.aggregate([{ $match: { ...q, assignedTo: q.assignedTo || { $ne: null } } }, { $group: { _id: '$assignedTo', total: { $sum: 1 }, won: { $sum: { $cond: [wonExpr, 1, 0] } }, value: { $sum: valExpr } } }, { $sort: { won: -1, value: -1, total: -1 } }, { $limit: 12 }]),
    Lead.aggregate([{ $match: q }, { $group: { _id: null, wonValue: { $sum: valExpr } } }]),
  ]);
  const count = Object.fromEntries(byStage.map((s) => [s._id, s.n]));
  const won = wonKeys.reduce((a, k) => a + (count[k] || 0), 0);
  const lost = lostKeys.reduce((a, k) => a + (count[k] || 0), 0);
  const open = total - won - lost;
  const names = Object.fromEntries((await User.find({ tenant: t._id }).select('name')).map((u) => [String(u._id), u.name]));
  const days = Object.fromEntries(daily.map((d) => [d._id, d.n]));
  const valueLabel = vf ? (t.fields.find((f) => f.key === vf)?.label || 'Won value') : 'Won value';
  res.json({
    total, newToday, due, unassigned: req.user.role === 'closer' ? 0 : unassigned, duplicates, won, lost, open,
    conversion: won + lost ? Math.round((won / (won + lost)) * 100) : null,
    settledVolume: Math.round(agg[0]?.wonValue || 0), valueLabel, hasValue: !!vf, currency: t.currency,
    stages: t.stages.map((s) => ({ key: s.key, label: s.label, color: s.color, type: s.type, n: count[s.key] || 0 })),
    outcomes: [{ label: 'Open', n: open, color: '#94a3b8' }, { label: 'Won', n: won, color: '#0e9f6e' }, { label: 'Lost', n: lost, color: '#ef4444' }],
    sources: bySource.map((s) => ({ label: s._id || 'Not set', n: s.n })),
    daily: Array.from({ length: DAYS }, (_, i) => { const k = dayKey(zone, new Date(+from + i * 864e5 + 432e5)); return { day: k, n: days[k] || 0 }; }),
    team: byOwner.map((o) => ({ name: names[String(o._id)] || 'Former user', total: o.total, won: o.won, value: Math.round(o.value || 0) })),
  });
}));
module.exports = router;
