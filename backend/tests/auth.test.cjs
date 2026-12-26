const test=require('node:test');
const assert=require('node:assert/strict');
const {startFixture,json}=require('./helpers/api-fixture.cjs');
const {demoEmail,demoPassword}=require('../server/seed-data');

test('registration validates required details, hashes passwords and rejects duplicate accounts',async()=>{
  const fixture=await startFixture('pulsepoint_auth_test');
  try{
    const invalid=await fixture.request('/api/auth/register',json('POST',{name:'X',email:'bad',password:'short',age:500}));
    assert.equal(invalid.response.status,400);
    const registered=await fixture.request('/api/auth/register',json('POST',{name:'Nisha Rao',email:'nisha@example.test',password:'StudentDemo!9',age:23,phone:'555-0101'}));
    assert.equal(registered.response.status,201);
    assert.equal(registered.body.patient.name,'Nisha Rao');
    assert.equal(Object.hasOwn(registered.body.patient,'passwordHash'),false);
    const stored=await fixture.db.collection('patients').findOne({email:'nisha@example.test'});
    assert.match(stored.passwordHash,/^scrypt\$/);
    assert.equal(Object.hasOwn(stored,'password'),false);
    const duplicate=await fixture.request('/api/auth/register',json('POST',{name:'Nisha Rao',email:'NISHA@example.test',password:'StudentDemo!9',age:23}));
    assert.equal(duplicate.response.status,409);
  }finally{await fixture.close();}
});

test('demo patient can log in, restore and end a MongoDB-backed session',async()=>{
  const fixture=await startFixture('pulsepoint_auth_test');
  try{
    const wrong=await fixture.request('/api/auth/login',json('POST',{email:demoEmail,password:'incorrect'}));assert.equal(wrong.response.status,401);
    const login=await fixture.request('/api/auth/login',json('POST',{email:demoEmail,password:demoPassword}));assert.equal(login.response.status,200);assert.ok(login.cookie);
    const session=await fixture.request('/api/auth/session',{headers:{cookie:login.cookie}});assert.equal(session.body.patient.name,'Iniya');
    const tampered=`${login.cookie.slice(0,-1)}x`;const rejected=await fixture.request('/api/auth/session',{headers:{cookie:tampered}});assert.equal(rejected.body.patient,null);
    const privateProfile=await fixture.request('/api/profile',{headers:{cookie:login.cookie}});assert.equal(privateProfile.body.patient.email,demoEmail);
    const logout=await fixture.request('/api/auth/logout',json('POST',{},login.cookie));assert.equal(logout.response.status,200);
    const ended=await fixture.request('/api/auth/session',{headers:{cookie:login.cookie}});assert.equal(ended.body.patient,null);
  }finally{await fixture.close();}
});

test('parallel registration of the same email returns one clear duplicate response',async()=>{
  const fixture=await startFixture('pulsepoint_auth_test');try{
    const payload={name:'Concurrent Patient',email:'parallel@example.test',password:'StudentDemo!9',age:32};
    const results=await Promise.all([fixture.request('/api/auth/register',json('POST',payload)),fixture.request('/api/auth/register',json('POST',payload))]);
    assert.deepEqual(results.map(row=>row.response.status).sort(),[201,409]);
    assert.match(results.find(row=>row.response.status===409).body.error,/already exists/i);
  }finally{await fixture.close();}
});

test('profile and appointment routes require a patient session and scope reads to that account',async()=>{
  const fixture=await startFixture('pulsepoint_auth_test');
  try{
    assert.equal((await fixture.request('/api/profile')).response.status,401);
    assert.equal((await fixture.request('/api/appointments')).response.status,401);
    const a=await fixture.request('/api/auth/register',json('POST',{name:'Patient One',email:'one@example.test',password:'StudentDemo!9',age:21}));
    const b=await fixture.request('/api/auth/register',json('POST',{name:'Patient Two',email:'two@example.test',password:'StudentDemo!9',age:22}));
    const hidden=await fixture.request('/api/profile',{headers:{cookie:b.cookie}});assert.equal(hidden.body.patient.email,'two@example.test');
    const afterLogout=await fixture.request('/api/profile',{headers:{cookie:null}});assert.equal(afterLogout.response.status,401);
    assert.notEqual(a.cookie,b.cookie);
  }finally{await fixture.close();}
});
