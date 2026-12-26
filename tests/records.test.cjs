const test=require('node:test');const assert=require('node:assert/strict');const{startFixture,json}=require('./helpers/api-fixture.cjs');

test('medical records and prescriptions are visible only to the owning patient',async()=>{
 const f=await startFixture('pulsepoint_records_test');try{
  const first=await f.request('/api/auth/register',json('POST',{name:'Record Owner',email:'record-owner@example.test',password:'StudentDemo!9',age:31}));
  const second=await f.request('/api/auth/register',json('POST',{name:'Other Patient',email:'other-record@example.test',password:'StudentDemo!9',age:33}));
  await f.db.collection('medicalRecords').insertOne({_id:'REC-OWN',patientId:first.body.patient.id,doctorId:'DOC-202',appointmentId:'APT-1',department:'Orthopedics',date:new Date(),diagnosis:'Fictional visit summary',prescription:'Sample prescription',notes:'Demo note'});
  const own=await f.request('/api/records',{headers:{cookie:first.cookie}});const other=await f.request('/api/records',{headers:{cookie:second.cookie}});
  assert.equal(own.body.records.length,1);assert.equal(own.body.records[0].prescription,'Sample prescription');assert.equal(other.body.records.length,0);
  assert.equal((await f.request('/api/records')).response.status,401);
 }finally{await f.close();}
});
