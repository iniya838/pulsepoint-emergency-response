const test=require('node:test');
const assert=require('node:assert/strict');
const {startFixture}=require('./helpers/api-fixture.cjs');
const {demoEmail}=require('../server/seed-data');

test('seed creates diverse fictional doctors, 50+ sample patients and varied appointments idempotently',async()=>{
  const fixture=await startFixture('pulsepoint_seed_test');
  try{
    const doctors=await fixture.db.collection('doctors').find({}).toArray();
    const patients=await fixture.db.collection('patients').find({seeded:true}).toArray();
    const appointments=await fixture.db.collection('appointments').find({seeded:true}).toArray();
    assert.equal(doctors.length,18);assert.ok(patients.length>=50);assert.ok(appointments.length>=18);
    assert.equal(new Set(doctors.map(row=>row._id)).size,18);
    for(const status of ['Available','In OP','In Consultation','On Break','Unavailable'])assert.ok(doctors.some(row=>row.status===status));
    assert.ok(new Set(appointments.map(row=>row.status)).size>=4);
    const before=await fixture.db.collection('patients').countDocuments({});
    const {seedDatabase}=require('../server/seed');await seedDatabase(fixture.db);await seedDatabase(fixture.db);
    assert.equal(await fixture.db.collection('patients').countDocuments({}),before);
    const demo=await fixture.db.collection('patients').findOne({email:demoEmail});assert.ok(demo.passwordHash);assert.equal(Object.hasOwn(demo,'password'),false);
    await fixture.db.collection('patients').insertOne({_id:'REGISTERED-KEEP',email:'keep@example.test',account:true,name:'Keep Me'});
    await seedDatabase(fixture.db);assert.ok(await fixture.db.collection('patients').findOne({_id:'REGISTERED-KEEP'}));
  }finally{await fixture.close();}
});
