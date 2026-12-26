const test=require('node:test');const assert=require('node:assert/strict');const{startFixture,json}=require('../helpers/api-fixture.cjs');

test('patient journey persists booking, OP check-in, queue, visit record and private account boundaries',async()=>{
 const f=await startFixture('pulsepoint_journey_test');try{
  const registration=await f.request('/api/auth/register',json('POST',{name:'Journey Patient',email:'journey@example.test',password:'StudentDemo!9',age:28,allergies:'Fictional demo value'}));assert.equal(registration.response.status,201);const cookie=registration.cookie;
  const doctors=await f.request('/api/doctors?status=Available');const available=doctors.body.doctors.find(doctor=>doctor.id==='DOC-205');assert.ok(available);
  const date=new Date(Date.now()+86400000).toISOString().slice(0,10);const booking=await f.request('/api/appointments',json('POST',{doctorId:available.id,date,time:'11:00',reason:'Classroom demonstration visit'},cookie));assert.equal(booking.response.status,201);
  const staffCookie=await f.loginStaff('doctor');
  const status=await f.request('/api/demo/doctors/DOC-205/status',json('PATCH',{status:'In OP'},staffCookie));assert.equal(status.response.status,200);
  const checked=await f.request(`/api/appointments/${booking.body.appointment.id}/check-in`,json('POST',{},cookie));assert.equal(checked.response.status,200);assert.ok(checked.body.queue.token);
  const queue=await f.request(`/api/queue/${booking.body.appointment.id}`,{headers:{cookie}});assert.equal(queue.body.queue.token,checked.body.queue.token);
  const called=await f.request(`/api/demo/appointments/${booking.body.appointment.id}/call`,json('POST',{},staffCookie));assert.equal(called.response.status,200);
  const completed=await f.request(`/api/demo/appointments/${booking.body.appointment.id}/consultation-complete`,json('POST',{diagnosis:'Fictional follow-up summary',prescription:'Sample prescription'},staffCookie));assert.equal(completed.response.status,201);
  const records=await f.request('/api/records',{headers:{cookie}});assert.equal(records.body.records[0].diagnosis,'Fictional follow-up summary');
  const notifications=await f.request('/api/notifications',{headers:{cookie}});assert.ok(notifications.body.notifications.some(note=>note.category==='record'));
  await f.request('/api/auth/logout',json('POST',{},cookie));const login=await f.request('/api/auth/login',json('POST',{email:'journey@example.test',password:'StudentDemo!9'}));assert.equal(login.response.status,200);
  const another=await f.request('/api/auth/register',json('POST',{name:'Other Account',email:'other-journey@example.test',password:'StudentDemo!9',age:30}));const privateAppointments=await f.request('/api/appointments',{headers:{cookie:another.cookie}});assert.equal(privateAppointments.body.appointments.length,0);
  const privateRecords=await f.request('/api/records',{headers:{cookie:another.cookie}});assert.equal(privateRecords.body.records.length,0);
 }finally{await f.close();}
});
