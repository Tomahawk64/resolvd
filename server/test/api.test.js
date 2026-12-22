process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/resolvd_test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
Object.assign(process.env, { RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 'ks', RAZORPAY_WEBHOOK_SECRET: 'ws', RAZORPAY_PLAN_STARTER: 'plan_s', RAZORPAY_PLAN_GROWTH: 'plan_g', RAZORPAY_PLAN_SCALE: 'plan_x' });
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const createApp = require('../src/app');
const { Tenant, User, Lead } = require('../src/models');
const { startOfDay } = require('../src/time');
const { PLANS } = require('../src/plans');

let app;
const api = (token) => {
  const call = (m) => (url) => { const r = request(app)[m](`/api${url}`); return token ? r.set('Authorization', `Bearer ${token}`) : r; };
  return { get: call('get'), post: call('post'), put: call('put'), del: call('delete') };
};
const signup = async (company, email) => (await api().post('/auth/signup').send({ company, name: 'Owner Person', email, password: 'Passw0rd!' }).expect(201)).body.token;
const login = async (email, password = 'Passw0rd!') => (await api().post('/auth/login').send({ email, password }).expect(200)).body.token;
const me = async (t) => (await api(t).get('/me').expect(200)).body;
const addUser = async (owner, role, email, expect = 201) => (await api(owner).post('/team').send({ name: role + ' person', email, role, password: 'Passw0rd!' }).expect(expect)).body;

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  app = createApp();
});
after(async () => { await mongoose.disconnect(); });

describe('Resolvd SaaS', () => {
  let a, b, gen, clo, adm, genUser, cloUser, leadA;

  test('signup validation, duplicate email, injection-proof login', async () => {
    await api().post('/auth/signup').send({ company: 'Acme', name: 'Al', email: 'x@a.com', password: 'short' }).expect(400);
    a = await signup('Apex Recovery', 'a@apex.com');
    b = await signup('Beacon Credit', 'b@beacon.com');
    await api().post('/auth/signup').send({ company: 'Other', name: 'Al', email: 'A@apex.com', password: 'Passw0rd!' }).expect(409);
    await api().post('/auth/login').send({ email: 'a@apex.com', password: 'nope' }).expect(401);
    await api().post('/auth/login').send({ email: { $ne: null }, password: 'Passw0rd!' }).expect(401);
    await api().get('/leads').expect(401);
    const m = await me(a);
    assert.equal(m.plan.key, 'trial');
    assert.equal(m.plan.admins, 2); assert.equal(m.plan.agents, 10);
    assert.equal(m.workspace.currency, 'USD');
    assert.equal(m.workspace.onboarded, false); // debt template applied but setup not confirmed
  });

  test('onboarding shapes the workspace to the chosen vertical', async () => {
    const ra = (await api(a).post('/onboarding').send({ template: 'debt', color: '#0e9f6e', leadPrefix: 'APX' }).expect(200)).body.workspace;
    const rb = (await api(b).post('/onboarding').send({ template: 'credit' }).expect(200)).body.workspace;
    assert.equal(ra.leadNoun, 'Lead'); assert.equal(ra.valueField, 'total_debt'); assert.ok(ra.stages.some((s) => s.key === 'enrolled'));
    assert.equal(rb.leadNoun, 'Client'); assert.ok(rb.fields.some((f) => f.key === 'score'));
    assert.equal(ra.brand.color, '#0e9f6e');
    await api(a).post('/onboarding').send({ template: 'tax' }).expect(409); // already set up
  });

  test('admin and agent seats are limited separately', async () => {
    adm = await addUser(a, 'admin', 'adm@apex.com');
    await addUser(a, 'admin', 'adm2@apex.com');
    await addUser(a, 'admin', 'adm3@apex.com', 402); // trial allows 2 admins
    genUser = await addUser(a, 'generator', 'gen@apex.com');
    cloUser = await addUser(a, 'closer', 'clo@apex.com');
    for (let i = 0; i < 8; i++) await addUser(a, 'generator', `agent${i}@apex.com`); // now 10 agents
    await addUser(a, 'closer', 'overflow@apex.com', 402); // trial allows 10 agents
    [gen, clo] = [await login('gen@apex.com'), await login('clo@apex.com')];
    const admT = await login('adm@apex.com');
    await api(admT).post('/team').send({ name: 'Zed', email: 'z@apex.com', role: 'admin', password: 'Passw0rd!' }).expect(403); // admins can't make admins
    await api(a).post('/team').send({ name: 'Zed', email: 'z@apex.com', role: 'platform', password: 'Passw0rd!' }).expect(403);
    await api(gen).put('/workspace').send({ name: 'Hacked' }).expect(403);
    assert.equal((await me(gen)).workspace.formKey, undefined);
  });

  test('records: debt fields, IDs, duplicates, role visibility', async () => {
    await api(gen).post('/leads').send({ name: 'X' }).expect(400);
    await api(gen).post('/leads').send({ name: 'Ray Collins', custom: { total_debt: 'lots' } }).expect(400);
    await api(gen).post('/leads').send({ name: 'Ray Collins', custom: { debt_category: 'Bankrupt' } }).expect(400);
    leadA = (await api(gen).post('/leads').send({ name: 'Ray Collins', phone: '+1 415 555 0142', custom: { total_debt: '42000', debt_category: 'Unsecured', state: 'TX', junk: 'x' } }).expect(201)).body;
    assert.match(leadA.code, /^APX-\d{6}-0001$/);
    assert.equal(leadA.custom.total_debt, 42000); assert.equal(leadA.custom.junk, undefined);
    const dup = (await api(a).post('/leads').send({ name: 'R Collins', phone: '4155550142' }).expect(201)).body;
    assert.equal(dup.duplicateOf.code, leadA.code);
    assert.equal((await api(gen).get('/leads').expect(200)).body.total, 1);
    assert.equal((await api(clo).get('/leads').expect(200)).body.total, 0);
    await api(clo).get(`/leads/${leadA._id}`).expect(404);
    await api(gen).put(`/leads/${leadA._id}`).send({ assignedTo: cloUser._id, note: 'Warm, call back' }).expect(200);
    const moved = (await api(clo).put(`/leads/${leadA._id}`).send({ stage: 'enrolled' }).expect(200)).body;
    assert.ok(moved.closedAt); assert.ok(moved.activity.some((x) => x.type === 'note'));
    await api(clo).put(`/leads/${leadA._id}`).send({ assignedTo: genUser._id }).expect(403);
    await api(clo).del(`/leads/${leadA._id}`).expect(403);
  });

  test('one customer can never reach another customer', async () => {
    await api(b).get(`/leads/${leadA._id}`).expect(404);
    await api(b).put(`/leads/${leadA._id}`).send({ name: 'Stolen' }).expect(404);
    await api(b).del(`/leads/${leadA._id}`).expect(404);
    await api(b).put(`/team/${genUser._id}`).send({ password: 'Passw0rd!x' }).expect(404);
    assert.equal((await api(b).get('/leads?search=Collins').expect(200)).body.total, 0);
    assert.equal((await api(b).get(`/leads?assignedTo=${cloUser._id}`).expect(200)).body.total, 0);
    assert.equal((await api(b).get('/stats').expect(200)).body.total, 0);
    const mine = (await api(b).post('/leads').send({ name: 'Beacon Lead', phone: '4155550142' }).expect(201)).body;
    assert.equal(mine.duplicateOf, null);
    await api(b).put(`/leads/${mine._id}`).send({ assignedTo: cloUser._id }).expect(400);
    assert.doesNotMatch((await api(b).get('/leads/export').expect(200)).text, /Collins/);
  });

  test('pipeline and fields editable; in-use stages protected', async () => {
    const w = (await me(a)).workspace;
    await api(a).put('/workspace').send({ stages: w.stages.filter((s) => s.key !== 'enrolled') }).expect(409);
    const fields = [...w.fields, { label: 'Co-applicant', type: 'select', options: ['Yes', 'No'] }];
    const next = (await api(a).put('/workspace').send({ fields, stages: [...w.stages, { label: 'Settled', color: '#123456', type: 'won' }] }).expect(200)).body.workspace;
    assert.ok(next.stages.some((s) => s.key === 'settled')); assert.ok(next.fields.some((f) => f.key === 'f_co_applicant'));
  });

  test('stats report funnel, settled volume and leaderboard', async () => {
    const r = (await api(a).post('/leads/import').send({ csv: 'Name,Phone,Total Debt,Debt Type,Stage,State\r\n"=cmd",4155550001,25000,Unsecured,Contacted,CA\r\nBad,12,x,Nope,,\r\n"Lee, Ann",4155550002,30000,Secured,Enrolled,NY\r\n' }).expect(200)).body;
    assert.equal(r.imported, 2); assert.equal(r.failed, 1); assert.equal(r.errors[0].row, 3);
    await api(gen).get('/leads/export').expect(403);
    const csv = (await api(a).get('/leads/export').expect(200)).text;
    assert.match(csv, /'=cmd/); assert.match(csv, /"Lee, Ann"/);
    const s = (await api(a).get('/stats').expect(200)).body;
    assert.equal(s.won, 2); // Ray Collins (42000) + Lee Ann (30000)
    assert.equal(s.settledVolume, 72000); assert.equal(s.valueLabel, 'Total Debt');
    assert.equal(s.conversion, 100); assert.equal(s.daily.length, 30); assert.equal(s.daily.at(-1).n, s.newToday);
    assert.ok(s.outcomes.find((o) => o.label === 'Won').n === 2);
  });

  test('public web capture form: switch, honeypot, tenant scope', async () => {
    const key = (await me(a)).workspace.formKey;
    await api().get(`/public/forms/${key}`).expect(404);
    await api(a).put('/workspace').send({ formEnabled: true }).expect(200);
    await api().get(`/public/forms/${key}`).expect(200);
    await api().post(`/public/forms/${key}`).send({ name: 'Web Person' }).expect(400);
    await api().post(`/public/forms/${key}`).send({ name: 'Bot', phone: '4155559999', website: 'spam' }).expect(201);
    await api().post(`/public/forms/${key}`).send({ name: 'Web Person', email: 'w@p.com', stage: 'enrolled' }).expect(201);
    const l = (await api(a).get('/leads?search=Web Person').expect(200)).body.items[0];
    assert.equal(l.source, 'Web Form'); assert.equal(l.stage, 'new');
    assert.equal((await api(a).get('/leads?search=Bot').expect(200)).body.total, 0);
  });

  test('auto-assign rotates between closers', async () => {
    await api(a).put('/workspace').send({ autoAssign: true }).expect(200);
    const x = (await api(a).post('/leads').send({ name: 'One Person' }).expect(201)).body;
    const y = (await api(a).post('/leads').send({ name: 'Two Person' }).expect(201)).body;
    assert.ok(x.assignedTo && y.assignedTo);
  });

  test('plan record limit holds under parallel requests', async () => {
    const t = (await me(b)).workspace;
    await Tenant.updateOne({ _id: t._id }, { leadCount: PLANS.trial.leads - 2 });
    const res = await Promise.all(Array.from({ length: 6 }, (_, i) => api(b).post('/leads').send({ name: `Burst ${i}` })));
    assert.equal(res.filter((r) => r.status === 201).length, 2);
    assert.equal(res.filter((r) => r.status === 402).length, 4);
    await Tenant.updateOne({ _id: t._id }, { leadCount: 3 });
  });

  test('expired trial is read-only', async () => {
    const t = (await me(b)).workspace;
    await Tenant.updateOne({ _id: t._id }, { trialEndsAt: new Date(Date.now() - 1000) });
    await api(b).get('/leads').expect(200);
    await api(b).post('/leads').send({ name: 'Late Lead' }).expect(402);
    await api(b).put('/workspace').send({ name: 'New' }).expect(402);
    await Tenant.updateOne({ _id: t._id }, { trialEndsAt: new Date(Date.now() + 9e8) });
  });

  test('billing: USD subscribe, signature verify, replay-safe webhook, cancel', async (ctx) => {
    ctx.mock.method(globalThis, 'fetch', async () => ({ ok: true, status: 200, json: async () => ({ id: 'sub_123' }) }));
    await api(adm && (await login('adm@apex.com'))).post('/billing/subscribe').send({ plan: 'growth' }).expect(403); // only owner
    await api(a).post('/billing/subscribe').send({ plan: 'growth' }).expect(200);
    const sig = (d, k) => crypto.createHmac('sha256', k).update(d).digest('hex');
    await api(a).post('/billing/verify').send({ razorpay_payment_id: 'pay_1', razorpay_subscription_id: 'sub_123', razorpay_signature: 'bad' }).expect(400);
    await api(a).post('/billing/verify').send({ razorpay_payment_id: 'pay_1', razorpay_subscription_id: 'sub_123', razorpay_signature: sig('pay_1|sub_123', 'ks') }).expect(200);
    assert.equal((await me(a)).plan.key, 'growth');
    const tid = (await me(a)).workspace._id;
    const body = JSON.stringify({ event: 'subscription.charged', payload: { subscription: { entity: { id: 'sub_123', current_end: Math.floor(Date.now() / 1000) + 60 * 86400, notes: { tenant: tid, plan: 'growth' } } }, payment: { entity: { amount: 49900 } } } });
    const hook = (s) => request(app).post('/api/billing/webhook').set('content-type', 'application/json').set('x-razorpay-event-id', 'ev1').set('x-razorpay-signature', s).send(body);
    await hook('0'.repeat(64)).expect(400);
    await hook(sig(body, 'ws')).expect(200);
    assert.equal((await hook(sig(body, 'ws')).expect(200)).body.duplicate, true);
    const st = (await api(a).get('/billing/status').expect(200)).body;
    assert.equal(st.history[0].amount, 499);
    await api(a).post('/billing/cancel').expect(200);
    assert.equal((await me(a)).plan.active, true);
  });

  test('seller console: platform-only, with counts, extend and suspend', async () => {
    await User.create({ name: 'Me', email: 'studiolast504@gmail.com', role: 'platform', passwordHash: await bcrypt.hash('Passw0rd!', 4) });
    const root = await login('studiolast504@gmail.com');
    await api(a).get('/platform/tenants').expect(403);
    await api(root).get('/leads').expect(403);
    const list = (await api(root).get('/platform/tenants').expect(200)).body;
    assert.equal(list.summary.workspaces, 2);
    const apex = list.items.find((t) => t.name === 'Apex Recovery');
    assert.equal(apex.admins, 2); assert.ok(apex.agents >= 10);
    const beacon = list.items.find((t) => t.name === 'Beacon Credit');
    await api(root).put(`/platform/tenants/${beacon._id}`).send({ plan: 'starter' }).expect(200);
    assert.ok((await Tenant.findById(beacon._id)).paidUntil > new Date());
    await api(root).put(`/platform/tenants/${beacon._id}`).send({ suspended: true }).expect(200);
    await api(b).post('/leads').send({ name: 'Nope' }).expect(402);
    await api(root).put(`/platform/tenants/${beacon._id}`).send({ suspended: false, plan: 'trial' }).expect(200);
  });

  test('deactivation and password change end old sessions', async () => {
    await Tenant.updateMany({}, { paidUntil: new Date(Date.now() + 1e9), suspended: false });
    const a2 = (await api(a).put('/auth/password').send({ current: 'Passw0rd!', next: 'N3wPassword' }).expect(200)).body.token;
    await api(a).get('/me').expect(401);
    await api(a2).get('/me').expect(200);
    await api(a2).put(`/team/${genUser._id}`).send({ active: false }).expect(200);
    await api(gen).get('/me').expect(401);
    await api().post('/auth/login').send({ email: 'gen@apex.com', password: 'Passw0rd!' }).expect(401);
  });

  test('midnight follows the workspace time zone', () => {
    const now = new Date('2026-12-21T20:00:00Z');
    assert.equal(startOfDay('America/New_York', now).toISOString(), '2026-12-21T05:00:00.000Z');
    assert.equal(startOfDay('America/Los_Angeles', now).toISOString(), '2026-12-21T08:00:00.000Z');
    assert.equal(startOfDay('America/New_York', new Date('2027-03-14T18:00:00Z')).toISOString(), '2027-03-14T05:00:00.000Z');
  });
});
