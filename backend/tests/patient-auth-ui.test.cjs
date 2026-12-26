const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'../..','frontend');

test('welcome patient action opens the MongoDB-backed portal and the portal offers login and registration',()=>{
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');const portal=fs.readFileSync(path.join(root,'patient-portal.html'),'utf8');const script=fs.readFileSync(path.join(root,'patient-portal.js'),'utf8');
  assert.match(html,/data-open-role="patient"/);assert.match(html,/dashboard-sync\.js/);
  assert.match(portal,/patient-portal\.css/);assert.match(portal,/api-client\.js/);assert.match(portal,/patient-portal\.js/);
  for(const phrase of ['Create account','Sign in','demo.patient@pulsepoint.test','/api/auth/session','/api/auth/register','/api/auth/login'])assert.ok(script.includes(phrase),`expected portal auth UI to include ${phrase}`);
  assert.doesNotMatch(script,/localStorage/,'patient credentials and portal records must not be stored in browser local storage');
});

test('patient portal exposes doctor search, appointments, queue, records, profile, notifications and bounded polling',()=>{
  const script=fs.readFileSync(path.join(root,'patient-portal.js'),'utf8');const css=fs.readFileSync(path.join(root,'patient-portal.css'),'utf8');
  for(const endpoint of ['/api/doctors','/api/appointments','/api/records','/api/notifications','/api/profile','/api/queue/'])assert.ok(script.includes(endpoint),`missing patient feature endpoint ${endpoint}`);
  for(const text of ['Available','In OP','In Consultation','On Break','Unavailable','estimatedWaitMinutes','setInterval','10000','reschedule','check-in'])assert.ok(script.includes(text),`missing patient UI behavior ${text}`);
  assert.match(css,/@media\(max-width:700px\)/);
});
