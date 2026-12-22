// All prices in US dollars per month. Edit limits and prices here; Razorpay plan
// amounts (in the chosen currency) must match `price`.
// Seats: one Super Admin (the buyer) is always included and never counted.
// `admins` and `agents` are counted separately — agents are Generators + Closers.
const PLANS = {
  trial:   { name: 'Free trial', price: 0,    admins: 2,  agents: 10,  leads: 2000,   publicForm: true, export: true },
  starter: { name: 'Starter',    price: 199,  admins: 2,  agents: 20,  leads: 15000,  publicForm: true, export: true },
  growth:  { name: 'Growth',     price: 499,  admins: 5,  agents: 50,  leads: 75000,  publicForm: true, export: true },
  scale:   { name: 'Scale',      price: 1299, admins: 15, agents: 150, leads: 400000, publicForm: true, export: true },
};
const PAID = ['starter', 'growth', 'scale'];
const seatClass = (role) => (role === 'admin' ? 'admins' : role === 'generator' || role === 'closer' ? 'agents' : null);

// The plan in force now, and whether the workspace may still write data.
function entitlement(tenant, now = new Date()) {
  const plan = PLANS[tenant.plan] || PLANS.trial;
  let active = true;
  let reason = null;
  if (tenant.suspended) { active = false; reason = 'This workspace has been suspended. Contact support.'; }
  else if (tenant.plan === 'trial') {
    if (tenant.trialEndsAt && tenant.trialEndsAt < now) { active = false; reason = 'Your free trial has ended. Choose a plan to keep adding and editing data.'; }
  } else if (tenant.paidUntil && tenant.paidUntil < now) {
    active = false; reason = 'Your subscription has lapsed. Renew to keep adding and editing data.';
  }
  return { key: tenant.plan, ...plan, active, reason };
}
module.exports = { PLANS, PAID, seatClass, entitlement };
