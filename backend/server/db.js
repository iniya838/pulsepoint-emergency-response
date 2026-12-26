const { createRequire } = require('node:module');
const fs = require('node:fs');
const path = require('node:path');

function loadMongoClient() {
  try {
    return require('mongodb').MongoClient;
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    // The installed mongosh distribution bundles the official MongoDB driver.
    // This fallback lets the classroom demo run on the supplied Mac before npm
    // dependencies can be fetched; ordinary installs use the declared package.
    for(const shellPath of ['/opt/homebrew/bin/mongosh','/usr/local/bin/mongosh']){
      try{
        const resolved=fs.realpathSync(shellPath);
        const bundled=path.resolve(path.dirname(resolved),'..','node_modules','mongodb','package.json');
        return createRequire(bundled)('mongodb').MongoClient;
      }catch{}
    }
    throw new Error('MongoDB Node driver is not installed. Run npm install in this project folder.');
  }
}

let client = null;
let database = null;

async function connectDatabase(uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pulsepoint') {
  const MongoClient = loadMongoClient();
  const nextClient = new MongoClient(uri, { serverSelectionTimeoutMS: 2500 });
  try {
    await nextClient.connect();
    const nextDatabase = nextClient.db();
    await nextDatabase.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    client = nextClient;
    database = nextDatabase;
    return database;
  } catch (error) {
    await nextClient.close().catch(() => {});
    throw new Error(`MongoDB connection failed: ${error.message}`);
  }
}

function getDatabase() {
  if (!database) throw new Error('MongoDB is not connected. Start MongoDB, then restart the dashboard.');
  return database;
}

function isDatabaseConnected() {
  return Boolean(database && client && client.topology?.isConnected());
}

async function disconnectDatabase() {
  const active = client;
  client = null;
  database = null;
  if (active) await active.close();
}

module.exports = { connectDatabase, disconnectDatabase, getDatabase, isDatabaseConnected };
