const fs = require('node:fs');
const path = require('node:path');
const { connectDatabase, disconnectDatabase } = require('./server/db');
const { createApp } = require('./server/app');
const { seedDatabase } = require('./server/seed');

function loadEnvironment() {
  const envPath = path.resolve(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match || match[1] in process.env) continue;
    process.env[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
  }
}

async function startServer() {
  loadEnvironment();
  process.env.SESSION_SECRET ||= require('node:crypto').randomBytes(32).toString('hex');
  await connectDatabase(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pulsepoint');
  await seedDatabase();
  const port = Number(process.env.PORT || 3000);
  const server = createApp().listen(port, () => console.log(`PulsePoint is ready at http://localhost:${port}`));
  const shutdown = async () => {
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return server;
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error(`${error.message}\nStart MongoDB and check MONGODB_URI in .env.`);
    process.exitCode = 1;
  });
}

module.exports = { startServer, loadEnvironment };
