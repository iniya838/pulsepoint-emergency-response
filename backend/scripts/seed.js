const { connectDatabase, disconnectDatabase } = require('../server/db');
const { seedDatabase } = require('../server/seed');
require('../server').loadEnvironment();

async function main() {
  await connectDatabase(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pulsepoint');
  const result = await seedDatabase();
  console.log(`Seed ready: ${result.doctors} doctors, ${result.patients} fictional patients, demo login ${result.demoEmail}`);
  await disconnectDatabase();
}

main().catch(async error => {
  console.error(`Seed failed: ${error.message}`);
  await disconnectDatabase().catch(() => {});
  process.exitCode = 1;
});
