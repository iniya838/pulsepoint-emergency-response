const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { createApp } = require('../server/app');

test('health stays unavailable until MongoDB is connected', async () => {
  const app = createApp({ databaseReady: () => false });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: 'error', database: 'disconnected' });
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('health reports connected only after the MongoDB client is connected',async()=>{
  const {connectDatabase,disconnectDatabase,isDatabaseConnected}=require('../server/db');
  await connectDatabase(process.env.MONGODB_URI||'mongodb://127.0.0.1:27017/pulsepoint_test');
  const server=createApp({databaseReady:isDatabaseConnected}).listen(0);
  await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});
  try{
    const url=`http://127.0.0.1:${server.address().port}/api/health`;
    const connected=await fetch(url);assert.equal(connected.status,200);assert.deepEqual(await connected.json(),{status:'ok',database:'connected'});
    await disconnectDatabase();const disconnected=await fetch(url);assert.equal(disconnected.status,503);
  }finally{await new Promise(resolve=>server.close(()=>resolve()));await disconnectDatabase();}
});

test('serves the welcome dashboard but does not expose server source or environment files', async () => {
  const app = createApp({ databaseReady: () => true });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const page = await fetch(origin);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /PulsePoint|Emergency/);
    assert.equal((await fetch(`${origin}/server.js`)).status, 404);
    assert.equal((await fetch(`${origin}/.env`)).status, 404);
    assert.equal((await fetch(`${origin}/patient-portal.html`)).status,200);
    assert.equal((await fetch(`${origin}/patient-portal.js`)).status,200);
    assert.equal((await fetch(`${origin}/api/health`)).status, 200);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('database connection rejects an unreachable MongoDB server clearly', async () => {
  const { connectDatabase, disconnectDatabase } = require('../server/db');
  await assert.rejects(connectDatabase('mongodb://127.0.0.1:1/pulsepoint?serverSelectionTimeoutMS=150'), /Mongo|connect|ECONNREFUSED/i);
  await disconnectDatabase();
});

test('server startup fails clearly instead of silently falling back when MongoDB is down', () => {
  const result=spawnSync(process.execPath,[path.join(__dirname,'..','server.js')],{encoding:'utf8',timeout:10000,env:{...process.env,MONGODB_URI:'mongodb://127.0.0.1:1/pulsepoint',SESSION_SECRET:'test-only-secret'}});
  assert.equal(result.status,1);
  assert.match(result.stderr,/MongoDB connection failed/);
  assert.match(result.stderr,/Start MongoDB/);
  assert.doesNotMatch(result.stdout+result.stderr,/localStorage/i);
});
