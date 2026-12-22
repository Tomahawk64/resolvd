const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const billing = require('./routes/billing');

function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: { directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https://*.razorpay.com'],
      connectSrc: ["'self'", 'ws:', 'wss:', 'https://*.razorpay.com'],
      frameSrc: ['https://api.razorpay.com', 'https://checkout.razorpay.com'],
      // The public capture form is meant to be embedded on customers' sites.
      frameAncestors: [(req) => (req.path.startsWith('/f/') ? '*' : "'self'")],
      upgradeInsecureRequests: config.production ? [] : null,
    } },
    frameguard: false,
    // Payment windows open as popups and must be able to report back.
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginEmbedderPolicy: false,
  }));
  app.use(compression());
  app.post('/api/billing/webhook', express.raw({ type: '*/*', limit: '1mb' }), billing.webhook);
  app.use('/api/leads/import', express.json({ limit: '2mb' }));
  app.use(express.json({ limit: '300kb' }));
  app.use('/api', (req, _res, next) => { if (req.body === undefined || req.body === null) req.body = {}; next(); });

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/leads', require('./routes/leads'));
  app.use('/api/stats', require('./routes/stats'));
  app.use('/api/billing', billing.router);
  app.use('/api/platform', require('./routes/platform'));
  app.use('/api/public', require('./routes/public'));
  app.use('/api', require('./routes/workspace'));
  app.use('/api', (_req, res) => res.status(404).json({ message: 'Not found' }));

  const dist = path.join(__dirname, '../../web/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { index: false }));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use((err, _req, res, _next) => {
    const status = err.status || (err.name === 'ValidationError' ? 400 : 500);
    if (status >= 500 && status !== 502 && status !== 503) console.error(err);
    res.status(status).json({ message: status === 500 ? 'Something went wrong on our side' : err.message });
  });
  return app;
}
module.exports = createApp;
