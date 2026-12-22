const { Lead, Tenant, User } = require('./models');
const { entitlement } = require('./plans');
const { fail, str, isEmail, phoneKey } = require('./util');

function cleanCustom(tenant, input, { partial = false, existing = {} } = {}) {
  const out = { ...existing };
  const data = input && typeof input === 'object' ? input : {};
  for (const f of tenant.fields) {
    if (!Object.hasOwn(data, f.key)) {
      if (!partial && f.required) fail(400, `${f.label} is required`);
      continue;
    }
    const raw = str(data[f.key], f.type === 'textarea' ? 2000 : 300);
    if (raw === '') {
      if (f.required) fail(400, `${f.label} is required`);
      delete out[f.key];
      continue;
    }
    if (f.type === 'number' || f.type === 'currency') {
      const n = Number(raw.replace(/,/g, ''));
      if (!Number.isFinite(n)) fail(400, `${f.label} must be a number`);
      out[f.key] = n;
    } else if (f.type === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(raw))) fail(400, `${f.label} must be a date (YYYY-MM-DD)`);
      out[f.key] = raw;
    } else if (f.type === 'select') {
      if (!f.options.includes(raw)) fail(400, `${f.label} must be one of: ${f.options.join(', ')}`);
      out[f.key] = raw;
    } else out[f.key] = raw;
  }
  return out;
}

function contact(body, current = {}) {
  const pick = (k, max) => (body[k] === undefined ? current[k] || '' : str(body[k], max));
  const name = pick('name', 120);
  const email = pick('email', 254).toLowerCase();
  const phone = pick('phone', 30);
  if (name.length < 2) fail(400, 'Name needs at least 2 characters');
  if (email && !isEmail(email)) fail(400, 'Enter a valid email address');
  if (phone && (!/^[\d+\-()\s.]+$/.test(phone) || !phoneKey(phone))) fail(400, 'Enter a valid phone number');
  return { name, email, phone, phoneKey: phoneKey(phone), source: pick('source', 60) };
}

async function findDuplicate(tenantId, { email, phoneKey: pk }, excludeId) {
  const or = [];
  if (pk) or.push({ phoneKey: pk });
  if (email) or.push({ email });
  if (!or.length) return null;
  return Lead.findOne({ tenant: tenantId, $or: or, ...(excludeId && { _id: { $ne: excludeId } }) }).sort({ createdAt: 1 });
}

async function nextCloser(tenant) {
  const closers = await User.find({ tenant: tenant._id, role: 'closer', active: true }).sort({ createdAt: 1 }).select('_id');
  if (!closers.length) return null;
  const t = await Tenant.findByIdAndUpdate(tenant._id, { $inc: { assignSeq: 1 } }, { returnDocument: 'after' });
  return closers[(t.assignSeq - 1) % closers.length]._id;
}

async function createLead(tenant, body, { user = null, via = 'manual', checkRequired = true } = {}) {
  const plan = entitlement(tenant);
  if (!plan.active) fail(402, plan.reason);
  const base = contact(body);
  const custom = cleanCustom(tenant, body.custom, { partial: !checkRequired });
  const stage = tenant.stages.find((s) => s.key === body.stage) || tenant.stages[0];
  // Reserve a slot atomically so parallel requests cannot exceed the plan limit.
  const reserved = await Tenant.findOneAndUpdate(
    { _id: tenant._id, leadCount: { $lt: plan.leads } }, { $inc: { leadCount: 1, leadSeq: 1 } }, { returnDocument: 'after' });
  if (!reserved) fail(402, `Your ${plan.name} plan holds ${plan.leads} records. Upgrade to add more.`);
  try {
    const dup = await findDuplicate(tenant._id, base);
    const d = new Date().toISOString().slice(2, 10).replace(/-/g, '');
    const assignedTo = tenant.autoAssign ? await nextCloser(tenant) : null;
    return await Lead.create({
      ...base, custom, tenant: tenant._id, stage: stage.key, assignedTo,
      code: `${tenant.leadPrefix}-${d}-${String(reserved.leadSeq).padStart(4, '0')}`,
      createdBy: user?._id || null, duplicateOf: dup?._id || null,
      closedAt: stage.type === 'open' ? null : new Date(),
      activity: [{ by: user?.name || 'Web form', type: 'created', text: `Added via ${via}${dup ? `; matches ${dup.code}` : ''}` }],
    });
  } catch (err) {
    await Tenant.updateOne({ _id: tenant._id }, { $inc: { leadCount: -1 } });
    throw err;
  }
}
module.exports = { createLead, cleanCustom, contact, findDuplicate };
