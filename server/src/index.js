const http = require('http');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const config = require('./config');
const createApp = require('./app');
const { User } = require('./models');
const { userFromToken } = require('./util');

async function seedPlatformAdmin() {
  if (!config.platformEmail || (await User.exists({ role: 'platform' }))) return;
  if (config.platformPassword.length < 12) throw new Error('PLATFORM_ADMIN_PASSWORD must be at least 12 characters');
  await User.create({ name: 'Platform admin', email: config.platformEmail, role: 'platform', passwordHash: await bcrypt.hash(config.platformPassword, 12) });
  console.log('Created the platform admin account');
}

(async () => {
  await mongoose.connect(config.mongoUri);
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await seedPlatformAdmin();
  const app = createApp();
  const server = http.createServer(app);
  // Live updates carry no data, only "something changed"; clients refetch through the scoped API.
  const io = new Server(server);
  io.use(async (socket, next) => {
    const user = await userFromToken(String(socket.handshake.auth?.token || '')).catch(() => null);
    if (!user?.tenant) return next(new Error('unauthorized'));
    socket.join(String(user.tenant));
    next();
  });
  app.set('notify', (tenantId) => io.to(tenantId).emit('changed'));
  server.listen(config.port, () => console.log(`Resolvd running on http://localhost:${config.port}`));
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { io.close(); server.close(() => mongoose.disconnect().then(() => process.exit(0))); });
})().catch((err) => { console.error(err.message); process.exit(1); });
