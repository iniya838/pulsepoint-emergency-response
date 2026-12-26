const test=require('node:test');
const assert=require('node:assert/strict');
const {startFixture,json}=require('./helpers/api-fixture.cjs');

async function signIn(f){const {cookie}=await f.request('/api/auth/register',json('POST',{name:'Queue Tester',email:'queue@example.test',password:'StudentDemo!9',age:27}));return cookie;}
async function book(f,cookie,doctorId,time='10:00'){
  const date=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
  return f.request('/api/appointments',json('POST',{doctorId,date,time,reason:'Classroom demo visit'},cookie));
}

test('doctor search exposes profiles and status filters without private patient data',async()=>{
  const f=await startFixture('pulsepoint_appointments_test');try{
    const all=await f.request('/api/doctors');assert.equal(all.body.doctors.length,18);
    const filtered=await f.request('/api/doctors?specialty=Cardiology&status=Available');assert.ok(filtered.body.doctors.length);assert.ok(filtered.body.doctors.every(d=>d.specialty==='Cardiology'&&d.status==='Available'));
    assert.ok(all.body.doctors.every(d=>d.id&&d.name&&d.qualifications&&Number.isFinite(d.experience)&&d.department&&d.specialty&&d.schedule&&d.status&&Number.isFinite(d.rating)&&Number.isFinite(d.queueCount)));
  }finally{await f.close();}
});

test('booking, cancellation, rescheduling and OP-only check-in enforce appointment rules',async()=>{
  const f=await startFixture('pulsepoint_appointments_test');try{
    const cookie=await signIn(f);
    const noDoctor=await book(f,cookie,'DOC-204');assert.equal(noDoctor.response.status,409);
    const badDate=await f.request('/api/appointments',json('POST',{doctorId:'DOC-205',date:'2020-01-01',time:'09:00'},cookie));assert.equal(badDate.response.status,400);
    const appointment=await book(f,cookie,'DOC-205');assert.equal(appointment.response.status,201);
    const cancel=await f.request(`/api/appointments/${appointment.body.appointment.id}/cancel`,json('POST',{},cookie));assert.equal(cancel.response.status,200);
    const booked=await book(f,cookie,'DOC-205','11:00');const reschedule=await f.request(`/api/appointments/${booked.body.appointment.id}/reschedule`,json('POST',{date:new Date(Date.now()+3*86400000).toISOString().slice(0,10),time:'12:30'},cookie));assert.equal(reschedule.response.status,200);
    const closedDoctor=await book(f,cookie,'DOC-205','13:00');const rejected=await f.request(`/api/appointments/${closedDoctor.body.appointment.id}/check-in`,json('POST',{},cookie));assert.equal(rejected.response.status,409);
    const checkin=await book(f,cookie,'DOC-202','14:00');const joined=await f.request(`/api/appointments/${checkin.body.appointment.id}/check-in`,json('POST',{},cookie));assert.equal(joined.response.status,200);assert.ok(joined.body.queue.token>0);
    const cancelAfter=await f.request(`/api/appointments/${checkin.body.appointment.id}/cancel`,json('POST',{},cookie));assert.equal(cancelAfter.response.status,409);
    const queue=await f.request(`/api/queue/${checkin.body.appointment.id}`,{headers:{cookie}});assert.ok(queue.body.queue.position>=1);assert.equal(queue.body.queue.estimatedWaitMinutes,(queue.body.queue.position-1)*12);
  }finally{await f.close();}
});

test('concurrent check-ins receive unique stable tokens and queue notifications are scoped',async()=>{
  const f=await startFixture('pulsepoint_appointments_test');try{
    const aCookie=await signIn(f);const b=await f.request('/api/auth/register',json('POST',{name:'Second Queue',email:'queue2@example.test',password:'StudentDemo!9',age:29}));
    const bookedA=await book(f,aCookie,'DOC-202','09:15');const bookedB=await book(f,b.cookie,'DOC-202','09:30');
    const results=await Promise.all([
      f.request(`/api/appointments/${bookedA.body.appointment.id}/check-in`,json('POST',{},aCookie)),
      f.request(`/api/appointments/${bookedB.body.appointment.id}/check-in`,json('POST',{},b.cookie))
    ]);
    assert.ok(results.every(item=>item.response.status===200));assert.equal(new Set(results.map(item=>item.body.queue.token)).size,2);
    assert.equal(new Set(results.map(item=>item.body.queue.position)).size,2);
    const notesA=await f.request('/api/notifications',{headers:{cookie:aCookie}});const notesB=await f.request('/api/notifications',{headers:{cookie:b.cookie}});
    assert.ok(notesA.body.notifications.some(note=>note.category==='queue'));assert.ok(notesB.body.notifications.some(note=>note.category==='queue'));
    const ownNote=notesA.body.notifications.find(note=>note.category==='queue');assert.ok(ownNote);assert.equal((await f.request(`/api/notifications/${ownNote.id}/read`,{method:'PATCH',headers:{cookie:b.cookie}})).response.status,404);
  }finally{await f.close();}
});

test('duplicate check-in clicks for one appointment reserve only one queue token',async()=>{
  const f=await startFixture('pulsepoint_appointments_test');try{
    const cookie=await signIn(f);const appointment=await book(f,cookie,'DOC-202','15:00');const before=(await f.db.collection('doctors').findOne({_id:'DOC-202'})).nextToken;
    const responses=await Promise.all([
      f.request(`/api/appointments/${appointment.body.appointment.id}/check-in`,json('POST',{},cookie)),
      f.request(`/api/appointments/${appointment.body.appointment.id}/check-in`,json('POST',{},cookie))
    ]);
    assert.equal(responses.filter(item=>item.response.status===200).length,1);
    assert.equal(responses.filter(item=>item.response.status===409).length,1);
    const doctor=await f.db.collection('doctors').findOne({_id:'DOC-202'});
    const stored=await f.db.collection('appointments').findOne({_id:appointment.body.appointment.id});
    assert.equal(doctor.nextToken,before+1);assert.equal(stored.token,doctor.nextToken);
  }finally{await f.close();}
});
