const { connectDatabase, disconnectDatabase } = require('../../server/db');
const { createApp } = require('../../server/app');
const { seedDatabase } = require('../../server/seed');

async function startFixture(databaseName) {
  const base = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pulsepoint_test';
  const uri = base.replace(/\/[^/?]*(\?.*)?$/, `/${databaseName}$1`);
  const db = await connectDatabase(uri);
  for (const name of ['patients','doctors','appointments','notifications','medicalRecords','sessions']) await db.collection(name).deleteMany({});
  await seedDatabase(db);
  const server = createApp().listen(0);
  await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    db, origin,
    async request(route, options={}) {
      const response=await fetch(origin+route,options);
      const body=await response.json();
      return {response,body,cookie:response.headers.getSetCookie?.()[0]?.split(';')[0]||null};
    },
    async loginStaff(role='doctor') {
      const result=await this.request('/api/demo/login',json('POST',{role,password:process.env.DEMO_STAFF_PASSWORD||'PulsePointStaff!2026'}));
      if(result.response.status!==200)throw new Error(`Demo ${role} login failed: ${result.body.error}`);
      return result.cookie;
    },
    async close(){await new Promise(resolve=>server.close(()=>resolve()));await disconnectDatabase();}
  };
}

function json(method,body,cookie){return {method,headers:{'content-type':'application/json',...(cookie?{cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})};}
module.exports={startFixture,json};
