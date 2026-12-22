// Copies leads from an older single-company LMS database into one Resolvd workspace.
// Usage: OLD_MONGODB_URI=... MONGODB_URI=... npm run import:legacy -- owner@company.com ["Old organisation name"]
// The old database is only read. Running it twice does not create duplicates.
const mongoose = require('mongoose');
const config = require('../src/config');
const { User, Tenant, Lead } = require('../src/models');
const TEMPLATES = require('../src/templates');
const { phoneKey } = require('../src/util');

const STAGE = { SALE: 'enrolled', 'Sale Long Play': 'docs', 'Callback Needed': 'callback', 'No Answer': 'callback', 'Hang-up': 'callback', 'Not Interested': 'lost', 'Not Qualified': 'lost', 'DO NOT CALL': 'lost', 'DO NOT CALL - Litigator': 'lost', Affordability: 'lost', 'Unacceptable Creditors': 'lost', 'Not Serviceable State': 'lost' };
const STATUS = { successful: 'enrolled', 'follow-up': 'callback', interested: 'qualified', 'not-interested': 'lost', new: 'new' };
const text = (v, n) => String(v ?? '').trim().slice(0, n);

async function run(oldUri, ownerEmail, orgName) {
  const owner = await User.findOne({ email: ownerEmail.toLowerCase(), role: 'owner' });
  if (!owner) throw new Error(`No workspace owner with email ${ownerEmail}. Sign up in the app first.`);
  const tenant = await Tenant.findById(owner.tenant);
  const old = await mongoose.createConnection(oldUri).asPromise();
  try {
    const query = {};
    if (orgName) {
      const org = await old.collection('organizations').findOne({ name: orgName });
      if (!org) throw new Error(`No organisation called "${orgName}" in the old database`);
      query.organization = org._id;
    }
    const tpl = TEMPLATES.debt;
    if (!(await Lead.exists({ tenant: tenant._id }))) {
      Object.assign(tenant, { template: 'debt', stages: tpl.stages, fields: tpl.fields, roles: tpl.roles, leadNoun: tpl.leadNoun, currency: tpl.currency, sources: tpl.sources, onboarded: true });
    }
    let added = 0, skipped = 0;
    for await (const o of old.collection('leads').find(query).sort({ createdAt: 1 })) {
      const code = text(o.leadId, 40) || `OLD-${o._id}`;
      if (await Lead.exists({ tenant: tenant._id, code })) { skipped++; continue; }
      const custom = {};
      if (o.debtCategory) custom.debt_category = o.debtCategory === 'secured' ? 'Secured' : 'Unsecured';
      for (const [from, to] of [['totalDebtAmount', 'total_debt'], ['numberOfCreditors', 'creditors'], ['monthlyDebtPayment', 'monthly_payment']]) {
        if (o[from] !== undefined && o[from] !== null && Number.isFinite(Number(o[from]))) custom[to] = Number(o[from]);
      }
      if (tpl.fields.find((f) => f.key === 'credit_range').options.includes(o.creditScoreRange)) custom.credit_range = o.creditScoreRange;
      const stage = STAGE[o.leadProgressStatus] || STATUS[o.status] || 'new';
      const type = tpl.stages.find((s) => s.key === stage).type;
      const activity = [{ by: owner.name, type: 'created', text: 'Imported from the previous system' }];
      const extra = [['Debt types', (o.debtTypes || []).join(', ')], ['Address', [o.address, o.city, o.state, o.zipcode].filter(Boolean).join(', ')], ['Other phone', o.alternatePhone], ['Previous status', o.leadProgressStatus], ['Notes', o.notes], ['Follow-up notes', o.followUpNotes]]
        .filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');
      if (extra) activity.push({ by: owner.name, type: 'note', text: text(extra, 4000) });
      const name = text(o.name, 120) || 'Unnamed';
      const doc = {
        tenant: tenant._id, code, name, email: text(o.email, 254).toLowerCase(), phone: text(o.phone, 30), phoneKey: phoneKey(o.phone),
        source: text(o.source, 60), stage, custom, createdBy: owner._id, followUpAt: o.followUpDate || null,
        closedAt: type === 'open' ? null : o.updatedAt || new Date(), activity,
        createdAt: o.createdAt || new Date(), updatedAt: o.updatedAt || new Date(),
      };
      // Insert directly so the original dates are kept.
      await Lead.collection.insertOne(new Lead(doc).toObject({ depopulate: true, minimize: false }));
      added++;
    }
    tenant.leadCount = await Lead.countDocuments({ tenant: tenant._id });
    await tenant.save();
    return { added, skipped };
  } finally { await old.close(); }
}
module.exports = run;

if (require.main === module) {
  const [email, org] = process.argv.slice(2);
  if (!email || !process.env.OLD_MONGODB_URI) { console.error('Set OLD_MONGODB_URI and pass the workspace owner email'); process.exit(1); }
  mongoose.connect(config.mongoUri)
    .then(() => run(process.env.OLD_MONGODB_URI, email, org))
    .then((r) => console.log(`Imported ${r.added}, skipped ${r.skipped} already present`))
    .catch((e) => { console.error(e.message); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
}
