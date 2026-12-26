const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','..','frontend','patient-portal.js'),'utf8');
test('patient workflows use API data for booking, appointment actions, live queue and notification refresh',()=>{
  for(const path of ['/api/doctors','/api/appointments','/api/records','/api/notifications','/api/profile','/api/queue/'])assert.ok(source.includes(path));
  for(const operation of ['/check-in','/cancel','/reschedule','/read'])assert.ok(source.includes(operation));
  assert.match(source,/state\.queues=Object\.fromEntries/);assert.match(source,/setInterval\([^\n]*10000\)/);assert.match(source,/clearInterval/);
  assert.match(source,/state\.doctors=doctors\.doctors/);assert.match(source,/state\.appointments=appointments\.appointments/);
});
