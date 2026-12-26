const { getDatabase } = require('./db');
const { hashPassword } = require('./security');
const { doctors, patients, demoEmail, demoPassword, demoPatientName } = require('./seed-data');
const { randomUUID } = require('node:crypto');

async function seedDatabase(database = getDatabase()) {
  const people = database.collection('patients');
  const physicians = database.collection('doctors');
  const appointments = database.collection('appointments');
  await people.createIndex({ email: 1 }, { unique: true, sparse: true });
  await appointments.createIndex({ patientId: 1, date: -1 });
  await appointments.createIndex({ doctorId: 1, status: 1, checkedInAt: 1, token: 1 });
  await database.collection('notifications').createIndex({ patientId: 1, createdAt: -1 });
  await database.collection('medicalRecords').createIndex({ patientId: 1, date: -1 });
  for (const doctor of doctors) {
    const { _id, ...fields } = doctor;
    await physicians.updateOne({ _id }, { $setOnInsert: { ...fields, createdAt: new Date() } }, { upsert: true });
  }
  for (const patient of patients) {
    const { _id, ...fields } = patient;
    await people.updateOne({ _id }, { $setOnInsert: fields }, { upsert: true });
  }
  const demoPatientId = 'DEMO-PATIENT-001';
  const existingDemo = await people.findOne({ email: demoEmail });
  if (!existingDemo) {
    await people.insertOne({ _id: demoPatientId, name:demoPatientName, email:demoEmail, age:32, phone:'+91 90000 00001', allergies:'', conditions:'', medications:'', passwordHash:await hashPassword(demoPassword), account:true, seeded:true, createdAt:new Date() });
  } else {
    await people.updateOne({email:demoEmail,account:true},{$set:{name:demoPatientName}});
  }
  const patientIds = patients.map(patient => patient._id);
  const starterAppointments=[
    ['APT-301','ER-1041','DOC-201',35,'In Consultation','Cardiology follow-up',12],
    ['APT-302','ER-1039','DOC-202',90,'Booked','Orthopedic consultation',null],
    ['APT-303','ER-1040','DOC-203',-30,'Completed','General medicine consultation',null],
    ['APT-304','ER-1038','DOC-203',55,'Checked in','General medicine visit',8]
  ];
  for(const [id,patientId,doctorId,minutes,status,reason,token] of starterAppointments){
    const date=new Date(Date.now()+minutes*60000);await appointments.updateOne({_id:id},{$setOnInsert:{patientId,doctorId,date,time:date.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}),status,reason,seeded:true,token,checkedInAt:['Checked in','In Consultation'].includes(status)?new Date(date.getTime()-5*60000):null,createdAt:new Date() }},{upsert:true});
  }
  const demoAccount=await people.findOne({email:demoEmail});
  if(demoAccount){const date=new Date(Date.now()+2*86400000);await appointments.updateOne({_id:'APT-DEMO-001'},{$setOnInsert:{patientId:demoAccount._id,doctorId:'DOC-205',date,time:'11:30',status:'Booked',reason:'Neurology consultation',seeded:true,token:null,checkedInAt:null,createdAt:new Date()}},{upsert:true});}
  const statuses = ['Booked','Checked in','Completed','Cancelled','Completed'];
  for (let index=0; index<doctors.length; index++) {
    const doctor = doctors[index];
    const date = new Date(Date.now() + (index - 5) * 45 * 60000);
    await appointments.updateOne({ _id:`APT-${305+index}` }, { $set: {
      patientId:patientIds[index%patientIds.length], doctorId:doctor._id, date, time:date.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}),
      status:statuses[index%statuses.length], reason:`${doctor.specialty} consultation`, seeded:true, token:['Checked in','In Consultation'].includes(statuses[index%statuses.length])?index+1:null, checkedInAt:['Checked in','In Consultation'].includes(statuses[index%statuses.length])?new Date(date.getTime()-5*60000):null, createdAt:new Date()
    } }, { upsert:true });
    const scheduledDate=new Date(Date.now()+86400000+(index%6)*30*60000);
    await appointments.updateOne({_id:`APT-SCHEDULE-${doctor._id}`},{$set:{
      patientId:patientIds[index],doctorId:doctor._id,date:scheduledDate,
      time:scheduledDate.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}),
      status:'Booked',reason:`${doctor.specialty} scheduled visit`,seeded:true,
      token:null,checkedInAt:null
    },$setOnInsert:{createdAt:new Date()}},{upsert:true});
  }
  for(const doctor of doctors){
    const latest=await appointments.find({doctorId:doctor._id,token:{$type:'number'}}).sort({token:-1}).limit(1).next();
    if(latest)await physicians.updateOne({_id:doctor._id},{$max:{nextToken:latest.token}});
  }
  return { doctors:await physicians.countDocuments({}), patients:await people.countDocuments({ seeded:true }), demoEmail, demoPassword, uuid:randomUUID };
}

module.exports = { seedDatabase };
