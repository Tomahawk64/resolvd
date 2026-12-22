const { User, Tenant } = require('./models');
const jwt = require('jsonwebtoken');
const config = require('./config');
const { entitlement } = require('./plans');

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new HttpError(status, message); };
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Only strings are accepted from clients: objects such as {"$ne":null} never reach a query.
const str = (v, max = 200) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 254;
const isId = (v) => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v);
const phoneKey = (v) => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 7 ? d.slice(-10) : ''; };
const password = (v) => {
  if (typeof v !== 'string' || v.length < 8 || v.length > 72 || !/[a-z]/i.test(v) || !/\d/.test(v)) fail(400, 'Password needs 8 or more characters with at least one letter and one number');
  return v;
};

const sign = (user) => jwt.sign({ sub: String(user._id), v: user.tokenVersion }, config.jwtSecret, { expiresIn: '7d' });

async function userFromToken(token) {
  let payload;
  try { payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }); } catch { return null; }
  const user = await User.findById(payload.sub);
  if (!user || !user.active || user.tokenVersion !== payload.v) return null;
  return user;
}

// Re-reads user and tenant on every request so role changes and deactivation apply at once.
const auth = wrap(async (req, _res, next) => {
  const user = await userFromToken((req.headers.authorization || '').replace(/^Bearer /, ''));
  if (!user) fail(401, 'Please sign in again');
  req.user = user;
  if (user.role !== 'platform') {
    req.tenant = await Tenant.findById(user.tenant);
    if (!req.tenant) fail(401, 'Workspace not found');
  }
  next();
});

const role = (...roles) => (req, _res, next) => (roles.includes(req.user.role) ? next() : next(new HttpError(403, 'You do not have permission to do that')));
const tenantOnly = role('owner', 'admin', 'generator', 'closer');
const manager = role('owner', 'admin');

// Lapsed workspaces stay readable but cannot change data.
const writable = (req, _res, next) => {
  const e = entitlement(req.tenant);
  return e.active ? next() : next(new HttpError(402, e.reason));
};

module.exports = { HttpError, fail, wrap, str, isEmail, isId, phoneKey, password, sign, userFromToken, auth, role, tenantOnly, manager, writable };
