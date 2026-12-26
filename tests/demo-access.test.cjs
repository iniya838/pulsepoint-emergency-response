const test=require('node:test');
const assert=require('node:assert/strict');
const{startFixture,json}=require('./helpers/api-fixture.cjs');

test('demo data and appointment controls require a staff role session',async()=>{
 const f=await startFixture('pulsepoint_demo_access_test');try{
  const patient=await f.request('/api/auth/register',json('POST',{name:'Private Portal Patient',email:'private@example.test',password:'StudentDemo!9',age:35}));
  await f.db.collection('appointments').insertOne({_id:'APT-PRIVATE',patientId:patient.body.patient.id,doctorId:'DOC-202',date:new Date(Date.now()+86400000),time:'10:30',reason:'Private appointment',status:'Checked in',token:9,checkedInAt:new Date(),seeded:false});
  const state=await f.request('/api/demo/state?view=doctor');
  assert.equal(state.response.status,401);
  const call=await f.request('/api/demo/appointments/APT-PRIVATE/call',json('POST',{}));
  assert.equal(call.response.status,401);
  assert.equal((await f.db.collection('appointments').findOne({_id:'APT-PRIVATE'})).status,'Checked in');
  assert.equal((await f.request('/api/demo/login',json('POST',{role:'doctor',password:'wrong'}))).response.status,401);
  const login=await f.request('/api/demo/login',json('POST',{role:'doctor',password:process.env.DEMO_STAFF_PASSWORD||'PulsePointStaff!2026'}));
  assert.equal(login.response.status,200);
  assert.match(login.cookie,/pulsepoint_staff_session=/);
  const authenticated=await f.request('/api/demo/state?view=doctor',{headers:{cookie:login.cookie}});
  assert.equal(authenticated.response.status,200);
  assert.equal(authenticated.body.patients.find(row=>row._id===patient.body.patient.id).name,'Private Portal Patient');
  const wrongRole=await f.request('/api/demo/state?view=admin',{headers:{cookie:login.cookie}});
  assert.equal(wrongRole.response.status,403);
 }finally{await f.close();}
});

test('doctor call action preserves FIFO order when called with an appointment id',async()=>{
 const f=await startFixture('pulsepoint_demo_fifo_test');try{
  const cookie=await f.loginStaff('doctor');
  await f.db.collection('doctors').updateOne({_id:'DOC-202'},{$set:{status:'In OP',opActive:true}});
  await f.db.collection('appointments').deleteMany({doctorId:'DOC-202',status:'Checked in'});
  const now=new Date();
  await f.db.collection('appointments').insertMany([
   {_id:'APT-FIRST',patientId:'ER-1041',doctorId:'DOC-202',date:now,time:'10:00',status:'Checked in',token:1,checkedInAt:new Date(now-60000)},
   {_id:'APT-LATER',patientId:'ER-1042',doctorId:'DOC-202',date:now,time:'10:10',status:'Checked in',token:2,checkedInAt:now}
  ]);
  const skipped=await f.request('/api/demo/appointments/APT-LATER/call',json('POST',{},cookie));
  assert.equal(skipped.response.status,409);
  assert.equal((await f.db.collection('appointments').findOne({_id:'APT-LATER'})).status,'Checked in');
  const first=await f.request('/api/demo/appointments/APT-FIRST/call',json('POST',{},cookie));
  assert.equal(first.response.status,200);
  const second=await f.request('/api/demo/appointments/APT-LATER/call',json('POST',{},cookie));
  assert.equal(second.response.status,409);
 }finally{await f.close();}
});
