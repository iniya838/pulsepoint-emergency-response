const test=require('node:test');const assert=require('node:assert/strict');const{startFixture,json}=require('./helpers/api-fixture.cjs');

test('doctor call, completion, record and patient notification synchronize in MongoDB',async()=>{
 const f=await startFixture('pulsepoint_shared_test');try{
  const registered=await f.request('/api/auth/register',json('POST',{name:'Shared Workflow Patient',email:'shared@example.test',password:'StudentDemo!9',age:35}));
  const patientId=registered.body.patient.id;
  await f.db.collection('appointments').deleteMany({doctorId:'DOC-202',status:'Checked in'});
  await f.db.collection('appointments').insertOne({_id:'APT-SHARED',patientId,doctorId:'DOC-202',date:new Date(Date.now()+86400000),time:'10:30',reason:'Sample OP visit',status:'Checked in',token:9,checkedInAt:new Date(),seeded:true});
  const staffCookie=await f.loginStaff('doctor');
  const call=await f.request('/api/demo/appointments/APT-SHARED/call',json('POST',{},staffCookie));assert.equal(call.response.status,200);
  const doctor=await f.db.collection('doctors').findOne({_id:'DOC-202'});assert.equal(doctor.status,'In Consultation');
  const complete=await f.request('/api/demo/appointments/APT-SHARED/consultation-complete',json('POST',{diagnosis:'Fictional visit summary',prescription:'Demo prescription',notes:'Class project only'},staffCookie));assert.equal(complete.response.status,201);
  const appointments=await f.request('/api/appointments',{headers:{cookie:registered.cookie}});assert.equal(appointments.body.appointments.find(a=>a.id==='APT-SHARED').status,'Completed');
  const records=await f.request('/api/records',{headers:{cookie:registered.cookie}});assert.equal(records.body.records[0].prescription,'Demo prescription');
  const notifications=await f.request('/api/notifications',{headers:{cookie:registered.cookie}});assert.ok(notifications.body.notifications.some(note=>note.category==='record'));
  const snapshot=await f.request('/api/demo/state?view=doctor',{headers:{cookie:staffCookie}});assert.equal(snapshot.body.appointments.find(a=>a._id==='APT-SHARED').status,'Completed');
  const privateFields=snapshot.body.patients.find(person=>person._id===patientId);assert.equal(Object.hasOwn(privateFields,'email'),false);assert.equal(Object.hasOwn(privateFields,'allergies'),false);
 }finally{await f.close();}
});
