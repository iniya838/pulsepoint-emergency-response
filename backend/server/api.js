const crypto = require('node:crypto');
const { getDatabase } = require('./db');
const { validatePatient, safePatient } = require('./models/Patient');
const { safeDoctor, DOCTOR_STATUSES } = require('./models/Doctor');
const { safeRecord } = require('./models/MedicalRecord');
const { safeNotification } = require('./models/Notification');
const { hashPassword, verifyPassword, hashSessionId, signedSessionId, verifySessionId, parseCookies } = require('./security');
const { requirePatient } = require('./middleware/requirePatient');

class HttpError extends Error { constructor(status, message) { super(message); this.status=status; } }
const emailOk = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value||''));
const futureDate = value => { const date = new Date(value); if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) throw new HttpError(400,'Choose a future appointment date and time.'); return date; };
function send(response, status, payload, headers={}) { response.writeHead(status, { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', ...headers }); response.end(JSON.stringify(payload)); }
function cookie(value, maxAge) { return `pulsepoint_session=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${process.env.NODE_ENV==='production'?'; Secure':''}`; }
function staffCookie(value, maxAge) { return `pulsepoint_staff_session=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${process.env.NODE_ENV==='production'?'; Secure':''}`; }
async function demoRole(request) {
  const raw=verifySessionId(parseCookies(request.headers.cookie).pulsepoint_staff_session);if(!raw)return null;
  const session=await getDatabase().collection('sessions').findOne({_id:hashSessionId(raw),kind:'staff',expiresAt:{$gt:new Date()}});return session?.role||null;
}
async function requireDemoRole(request, roles) { const role=await demoRole(request);if(!role)throw new HttpError(401,'Sign in to the demo staff dashboard first.');if(!roles.includes(role))throw new HttpError(403,'This staff account cannot access that dashboard.');return role; }
function sameSecret(actual,expected) { const a=Buffer.from(String(actual||''));const b=Buffer.from(String(expected||''));return a.length===b.length&&a.length>0&&crypto.timingSafeEqual(a,b); }
function readBody(request) {
  return new Promise((resolve,reject)=>{
    let body='';
    request.on('data',chunk=>{body+=chunk;if(body.length>32768){reject(new HttpError(413,'Request is too large.'));request.destroy();}});
    request.on('end',()=>{if(!body){resolve({});return;}try{resolve(JSON.parse(body));}catch{reject(new HttpError(400,'Send valid JSON.'));}});
    request.on('error',reject);
  });
}
async function patientContext(request) { const context=await requirePatient(request); if(!context) throw new HttpError(401,'Sign in to your patient account first.'); return context; }
async function notify(db, patientId, category, message) { await db.collection('notifications').insertOne({ _id:crypto.randomUUID(), patientId, category, message, createdAt:new Date(), readAt:null }); }
function appointmentDto(row, doctor) { return { id:row._id, doctorId:row.doctorId, doctorName:doctor?.name||'Doctor', department:doctor?.department||'', date:row.date, time:row.time, status:row.status, token:row.token||null, reason:row.reason||'', checkedInAt:row.checkedInAt||null }; }
async function queuePosition(db, appointment) {
  const queue=await db.collection('appointments').find({ doctorId:appointment.doctorId, status:{ $in:['Checked in','In Consultation'] } }).sort({ checkedInAt:1, token:1 }).toArray();
  const position=queue.findIndex(entry=>entry._id===appointment._id)+1;
  return { token:appointment.token, position, ahead:Math.max(0,position-1), estimatedWaitMinutes:Math.max(0,position-1)*12, doctorId:appointment.doctorId, status:appointment.status };
}
async function doctorsDto(db, searchParams) {
  const all=await db.collection('doctors').find({}).sort({ name:1 }).toArray();
  const q=(searchParams.get('q')||'').toLowerCase();
  const specialty=searchParams.get('specialty'); const department=searchParams.get('department'); const status=searchParams.get('status');
  const result=[];
  for(const doctor of all){
    if(q&&!`${doctor.name} ${doctor.specialty} ${doctor.department}`.toLowerCase().includes(q))continue;
    if(specialty&&specialty!=='All'&&doctor.specialty!==specialty)continue;
    if(department&&department!=='All'&&doctor.department!==department)continue;
    if(status&&status!=='All'&&doctor.status!==status)continue;
    const queueCount=await db.collection('appointments').countDocuments({doctorId:doctor._id,status:'Checked in'});
    result.push(safeDoctor(doctor,queueCount));
  }
  return result;
}

async function handleApi(request,response,url) {
  const db=getDatabase(); const {pathname,searchParams}=url; const method=request.method;
  try {
    if(pathname==='/api/health'&&method==='GET')return send(response,200,{status:'ok',database:'connected'});
    if(pathname==='/api/auth/register'&&method==='POST'){
      const body=await readBody(request); const {errors,value}=validatePatient(body); if(errors.length)throw new HttpError(400,errors[0]);
      if(await db.collection('patients').findOne({email:value.email,account:true}))throw new HttpError(409,'An account with this email already exists. Sign in instead.');
      const patient={_id:`PAT-${crypto.randomUUID()}`, ...value,passwordHash:await hashPassword(String(body.password)),account:true,createdAt:new Date()};
      await db.collection('patients').insertOne(patient); return await createSession(request,response,patient,201);
    }
    if(pathname==='/api/auth/login'&&method==='POST'){
      const body=await readBody(request); const email=String(body.email||'').trim().toLowerCase();
      if(!emailOk(email)||typeof body.password!=='string')throw new HttpError(400,'Enter your email and password.');
      const patient=await db.collection('patients').findOne({email,account:true});
      if(!patient||!await verifyPassword(body.password,patient.passwordHash))throw new HttpError(401,'Email or password is incorrect.');
      return await createSession(request,response,patient,200);
    }
    if(pathname==='/api/auth/logout'&&method==='POST'){
      const sid=verifySessionId(parseCookies(request.headers.cookie).pulsepoint_session);
      if(sid)await db.collection('sessions').deleteOne({_id:hashSessionId(sid)});
      return send(response,200,{ok:true},{'set-cookie':cookie('',0)});
    }
    if(pathname==='/api/auth/session'&&method==='GET'){
      const context=await requirePatient(request); if(!context)return send(response,200,{patient:null});
      return send(response,200,{patient:safePatient(context.patient)});
    }
    if(pathname==='/api/demo/login'&&method==='POST'){
      const body=await readBody(request);const role=String(body.role||'');if(!['admin','doctor'].includes(role)||!sameSecret(body.password,process.env.DEMO_STAFF_PASSWORD||'PulsePointStaff!2026'))throw new HttpError(401,'Role or demo staff password is incorrect.');
      const raw=crypto.randomBytes(32).toString('base64url');const expiresAt=new Date(Date.now()+8*60*60*1000);await db.collection('sessions').insertOne({_id:hashSessionId(raw),kind:'staff',role,expiresAt,createdAt:new Date()});return send(response,200,{role},{'set-cookie':staffCookie(signedSessionId(raw),8*60*60)});
    }
    if(pathname==='/api/demo/session'&&method==='GET')return send(response,200,{role:await demoRole(request)});
    if(pathname==='/api/demo/logout'&&method==='POST'){
      const sid=verifySessionId(parseCookies(request.headers.cookie).pulsepoint_staff_session);if(sid)await db.collection('sessions').deleteOne({_id:hashSessionId(sid),kind:'staff'});return send(response,200,{ok:true},{'set-cookie':staffCookie('',0)});
    }
    if(pathname==='/api/demo/state'&&method==='GET'){
      const view=searchParams.get('view'); if(!['admin','doctor'].includes(view))throw new HttpError(400,'Choose the admin or doctor demo view.');
      await requireDemoRole(request,[view]);
      const [doctors,patients,appointments]=await Promise.all([
        db.collection('doctors').find({}).sort({name:1}).toArray(),
        db.collection('patients').find({$or:[{seeded:true},{account:true}]}).project({passwordHash:0,email:0,phone:0,allergies:0,conditions:0,medications:0}).toArray(),
        db.collection('appointments').find({}).toArray()
      ]);
      const patientMap=new Map(patients.map(patient=>[patient._id,patient]));
      return send(response,200,{view,doctors:doctors.map(d=>safeDoctor(d)),patients:patients.map(patient=>({...patient,description:patient.description||'Patient portal appointment',severity:patient.severity||'Low',status:patient.status||'Waiting',arrival:patient.arrival||patient.createdAt||new Date()})),appointments:appointments.filter(row=>patientMap.has(row.patientId)).map(row=>({...row,patientName:patientMap.get(row.patientId)?.name||row.patientId}))});
    }
    if(pathname==='/api/doctors'&&method==='GET')return send(response,200,{doctors:await doctorsDto(db,searchParams)});
    if(pathname==='/api/profile'&&method==='GET'){
      const {patient}=await patientContext(request);return send(response,200,{patient:safePatient(patient)});
    }
    if(pathname==='/api/profile'&&method==='PATCH'){
      const {patient}=await patientContext(request); const body=await readBody(request);
      const allowed={name:body.name,age:body.age,phone:body.phone,allergies:body.allergies,conditions:body.conditions,medications:body.medications};
      const merged={...patient,...Object.fromEntries(Object.entries(allowed).filter(([,v])=>v!==undefined)),password: 'unused!'};
      const {errors,value}=validatePatient(merged); if(errors.some(error=>!error.startsWith('Password')))throw new HttpError(400,errors.find(error=>!error.startsWith('Password')));
      delete value.email;const update={name:value.name,age:value.age,phone:value.phone,allergies:value.allergies,conditions:value.conditions,medications:value.medications};
      await db.collection('patients').updateOne({_id:patient._id,account:true},{$set:update});return send(response,200,{patient:safePatient({...patient,...update})});
    }
    const auth=pathname.match(/^\/api\/(appointments|records|notifications|queue)(?:\/([^/]+))?(?:\/(cancel|reschedule|check-in|read))?$/);
    if(auth){
      const {patient}=await patientContext(request); const [,resource,id,action]=auth; const own={patientId:patient._id};
      if(resource==='appointments'&&method==='GET'){
        const rows=await db.collection('appointments').find(own).sort({date:-1}).toArray();const docs=await db.collection('doctors').find({_id:{$in:[...new Set(rows.map(r=>r.doctorId))]}}).toArray();const byId=new Map(docs.map(d=>[d._id,d]));return send(response,200,{appointments:rows.map(row=>appointmentDto(row,byId.get(row.doctorId)))});
      }
      if(resource==='appointments'&&method==='POST'&&!id){
        const body=await readBody(request);const doctor=await db.collection('doctors').findOne({_id:String(body.doctorId||'')});if(!doctor)throw new HttpError(404,'Doctor not found.');if(!['Available','In OP'].includes(doctor.status))throw new HttpError(409,'This doctor is not accepting bookings right now.');
        const date=futureDate(`${body.date||''}T${body.time||'00:00'}:00`);const reason=String(body.reason||'Consultation').trim().slice(0,120);const appointment={_id:`APT-${crypto.randomUUID()}`,patientId:patient._id,doctorId:doctor._id,date,time:String(body.time||''),reason,status:'Booked',token:null,checkedInAt:null,seeded:false,createdAt:new Date()};
        await db.collection('appointments').insertOne(appointment);await notify(db,patient._id,'appointment',`Appointment booked with ${doctor.name} for ${date.toLocaleString()}.`);return send(response,201,{appointment:appointmentDto(appointment,doctor)});
      }
      if(resource==='appointments'&&id&&action&&method==='POST'){
        const appointment=await db.collection('appointments').findOne({_id:id,...own});if(!appointment)throw new HttpError(404,'Appointment not found.');
        const doctor=await db.collection('doctors').findOne({_id:appointment.doctorId});
        if(action==='cancel'){
          if(appointment.status!=='Booked'||new Date(appointment.date)<=new Date())throw new HttpError(409,'Only future booked appointments can be cancelled.');
          const changed=await db.collection('appointments').updateOne({_id:id,patientId:patient._id,status:'Booked'},{$set:{status:'Cancelled',updatedAt:new Date()}});if(!changed.matchedCount)throw new HttpError(409,'This appointment was already updated.');await notify(db,patient._id,'appointment','Your appointment was cancelled.');return send(response,200,{ok:true,status:'Cancelled'});
        }
        if(action==='reschedule'){
          if(appointment.status!=='Booked'||new Date(appointment.date)<=new Date())throw new HttpError(409,'Only future booked appointments can be rescheduled.');
          const body=await readBody(request);const date=futureDate(`${body.date||''}T${body.time||'00:00'}:00`);const changed=await db.collection('appointments').updateOne({_id:id,patientId:patient._id,status:'Booked'},{$set:{date,time:String(body.time||''),updatedAt:new Date()}});if(!changed.matchedCount)throw new HttpError(409,'This appointment was already updated.');await notify(db,patient._id,'appointment',`Your appointment with ${doctor?.name||'your doctor'} was rescheduled.`);return send(response,200,{ok:true,date,time:String(body.time||'')});
        }
        if(action==='check-in'){
          if(appointment.status!=='Booked')throw new HttpError(409,'This appointment cannot join the queue.');if(!doctor||doctor.status!=='In OP'||!doctor.opActive)throw new HttpError(409,'Check-in is available only while the doctor is In OP.');
          const before=await db.collection('appointments').find({doctorId:doctor._id,status:'Checked in'}).sort({checkedInAt:1,token:1}).toArray();
          const checkedInAt=new Date();const reserved=await db.collection('appointments').findOneAndUpdate({_id:id,patientId:patient._id,status:'Booked'},{$set:{status:'Checking in',checkedInAt}},{returnDocument:'after'});if(!reserved)throw new HttpError(409,'This appointment was already updated.');
          const tokenResult=await db.collection('doctors').findOneAndUpdate({_id:doctor._id,status:'In OP',opActive:true},{$inc:{nextToken:1}},{returnDocument:'after'});if(!tokenResult){await db.collection('appointments').updateOne({_id:id,patientId:patient._id,status:'Checking in'},{$set:{status:'Booked'},$unset:{checkedInAt:''}});throw new HttpError(409,'The doctor is not currently in OP.');}
          const token=tokenResult.nextToken||1;const changed=await db.collection('appointments').findOneAndUpdate({_id:id,patientId:patient._id,status:'Checking in'},{$set:{status:'Checked in',token}},{returnDocument:'after'});if(!changed)throw new HttpError(409,'This appointment could not be added to the queue.');
          await notify(db,patient._id,'queue',`You checked in with ${doctor.name}. Your queue token is ${token}.`);return send(response,200,{queue:await queuePosition(db,changed)});
        }
      }
      if(resource==='queue'&&id&&method==='GET'){
        const row=await db.collection('appointments').findOne({_id:id,...own,status:{$in:['Checked in','In Consultation']}});if(!row)throw new HttpError(404,'No active queue entry for this appointment.');return send(response,200,{queue:await queuePosition(db,row)});
      }
      if(resource==='records'&&method==='GET'){
        const rows=await db.collection('medicalRecords').find(own).sort({date:-1}).toArray();return send(response,200,{records:rows.map(safeRecord)});
      }
      if(resource==='notifications'&&method==='GET'){
        const rows=await db.collection('notifications').find(own).sort({createdAt:-1}).limit(50).toArray();return send(response,200,{notifications:rows.map(safeNotification),unreadCount:rows.filter(row=>!row.readAt).length});
      }
      if(resource==='notifications'&&id&&action==='read'&&method==='PATCH'){
        const result=await db.collection('notifications').updateOne({_id:id,...own},{$set:{readAt:new Date()}});if(!result.matchedCount)throw new HttpError(404,'Notification not found.');return send(response,200,{ok:true});
      }
    }
    const demoStatus=pathname.match(/^\/api\/demo\/doctors\/([^/]+)\/status$/);
    if(demoStatus&&method==='PATCH'){
      await requireDemoRole(request,['admin','doctor']);
      const body=await readBody(request);if(!DOCTOR_STATUSES.includes(body.status))throw new HttpError(400,'Choose a valid doctor status.');const result=await db.collection('doctors').findOneAndUpdate({_id:demoStatus[1],seeded:true},{$set:{status:body.status,opActive:['In OP','In Consultation'].includes(body.status),updatedAt:new Date()}},{returnDocument:'after'});if(!result)throw new HttpError(404,'Demo doctor not found.');
      const eligible=await db.collection('appointments').distinct('patientId',{doctorId:result._id,status:{$in:['Booked','Checked in']}});for(const patientId of eligible)await notify(db,patientId,'doctor',`${result.name} status changed to ${result.status}.`);return send(response,200,{doctor:safeDoctor(result)});
    }
    const demoDoctor=pathname.match(/^\/api\/demo\/doctors\/([^/]+)$/);
    if(demoDoctor&&method==='PATCH'){
      await requireDemoRole(request,['admin','doctor']);
      const body=await readBody(request);const updates={updatedAt:new Date()};
      if(body.schedule!==undefined){const schedule=String(body.schedule).trim();if(schedule.length<3||schedule.length>80)throw new HttpError(400,'Enter a valid doctor schedule.');updates.schedule=schedule;}
      if(body.status!==undefined){if(!DOCTOR_STATUSES.includes(body.status))throw new HttpError(400,'Choose a valid doctor status.');updates.status=body.status;updates.opActive=['In OP','In Consultation'].includes(body.status);}
      const result=await db.collection('doctors').findOneAndUpdate({_id:demoDoctor[1],seeded:true},{$set:updates},{returnDocument:'after'});if(!result)throw new HttpError(404,'Demo doctor not found.');
      return send(response,200,{doctor:safeDoctor(result)});
    }
    if(pathname==='/api/demo/patients'&&method==='POST'){
      await requireDemoRole(request,['admin']);
      const body=await readBody(request);const name=String(body.name||'').trim();const age=Number(body.age);if(name.length<2||name.length>70||!Number.isInteger(age)||age<0||age>120)throw new HttpError(400,'Enter a patient name and an age from 0 to 120.');
      const ids=await db.collection('patients').find({_id:/^ER-\d+$/}).project({_id:1}).toArray();const highestId=ids.reduce((highest,row)=>Math.max(highest,Number(row._id.slice(3))||0),1041);const patient={_id:`ER-${highestId+1}`,name,age,phone:String(body.contact||'').slice(0,30),description:String(body.description||'Demo visit').trim().slice(0,120),severity:['Critical','Moderate','Low'].includes(body.severity)?body.severity:'Moderate',location:String(body.location||'Central Junction').slice(0,60),status:'Waiting',arrival:new Date(),history:[],seeded:true};await db.collection('patients').insertOne(patient);return send(response,201,{patient});
    }
    const call=pathname.match(/^\/api\/demo\/appointments\/([^/]+)\/call$/);
    if(call&&method==='POST'){
      await requireDemoRole(request,['doctor']);
      const appointment=await db.collection('appointments').findOne({_id:call[1],status:'Checked in'});if(!appointment)throw new HttpError(409,'Only a checked-in appointment can be called.');
      const queue=await db.collection('appointments').find({doctorId:appointment.doctorId,status:'Checked in'}).sort({checkedInAt:1,token:1}).limit(1).toArray();if(queue[0]?._id!==appointment._id)throw new HttpError(409,'Call the next patient in the doctor queue.');
      const doctor=await db.collection('doctors').findOneAndUpdate({_id:appointment.doctorId,status:'In OP',opActive:true,currentAppointmentId:null},{$set:{status:'In Consultation',currentAppointmentId:appointment._id}},{returnDocument:'after'});if(!doctor)throw new HttpError(409,'Start the doctor OP session and finish the active consultation first.');
      const claimed=await db.collection('appointments').updateOne({_id:appointment._id,status:'Checked in'},{$set:{status:'In Consultation'}});if(!claimed.matchedCount){await db.collection('doctors').updateOne({_id:doctor._id,currentAppointmentId:appointment._id},{$set:{status:'In OP'},$unset:{currentAppointmentId:''}});throw new HttpError(409,'This appointment changed before it could be called.');}
      await notify(db,appointment.patientId,'queue',`${doctor.name} is ready for your consultation.`);return send(response,200,{ok:true,status:'In Consultation'});
    }
    const complete=pathname.match(/^\/api\/demo\/appointments\/([^/]+)\/consultation-complete$/);
    if(complete&&method==='POST'){
      await requireDemoRole(request,['doctor']);
      const appointment=await db.collection('appointments').findOne({_id:complete[1],status:'In Consultation'});if(!appointment)throw new HttpError(404,'This appointment is not the active consultation.');const doctor=await db.collection('doctors').findOne({_id:appointment.doctorId,currentAppointmentId:appointment._id});if(!doctor)throw new HttpError(409,'Only the doctor’s active consultation can be completed.');const patient=await db.collection('patients').findOne({_id:appointment.patientId,$or:[{seeded:true},{account:true}]});if(!patient)throw new HttpError(404,'No fictional demo patient is linked to that visit.');const body=await readBody(request);const diagnosis=String(body.diagnosis||'').trim().slice(0,200);if(diagnosis.length<2)throw new HttpError(400,'Enter a short demo visit summary.');const record={_id:`REC-${crypto.randomUUID()}`,patientId:appointment.patientId,doctorId:appointment.doctorId,appointmentId:appointment._id,department:doctor.department||'',date:new Date(),diagnosis,prescription:String(body.prescription||'').trim().slice(0,500),notes:String(body.notes||'').trim().slice(0,1000),seeded:Boolean(patient.seeded)};
      const claimed=await db.collection('appointments').updateOne({_id:appointment._id,status:'In Consultation'},{$set:{status:'Completed',completedAt:new Date()}});if(!claimed.matchedCount)throw new HttpError(409,'This consultation was already completed.');
      await db.collection('medicalRecords').insertOne(record);await db.collection('doctors').updateOne({_id:appointment.doctorId,currentAppointmentId:appointment._id},{$set:{status:'In OP',opActive:true},$unset:{currentAppointmentId:''}});await notify(db,appointment.patientId,'record','A visit summary and prescription are available in your portal.');return send(response,201,{record:safeRecord(record)});
    }
    throw new HttpError(404,'API endpoint not found.');
  } catch(error) {
    if(error?.code===11000&&pathname==='/api/auth/register')return send(response,409,{error:'An account with this email already exists. Sign in instead.'});
    const status=error instanceof HttpError?error.status:500;
    return send(response,status,{error:status===500?'The request could not be completed.':error.message, ...(status===500&&process.env.NODE_ENV==='development'?{detail:error.message}:{})});
  }
}

async function createSession(request,response,patient,status){
  const db=getDatabase();const existing=verifySessionId(parseCookies(request.headers.cookie).pulsepoint_session);if(existing)await db.collection('sessions').deleteOne({_id:hashSessionId(existing)});
  const raw=crypto.randomBytes(32).toString('base64url');const expiresAt=new Date(Date.now()+7*24*60*60*1000);await db.collection('sessions').insertOne({_id:hashSessionId(raw),patientId:patient._id,expiresAt,createdAt:new Date()});
  return send(response,status,{patient:safePatient(patient)},{'set-cookie':cookie(signedSessionId(raw),7*24*60*60)});
}

module.exports = { handleApi, HttpError, readBody, queuePosition };
