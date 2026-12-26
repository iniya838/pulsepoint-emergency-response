const doctors = [
  ['DOC-201','Dr. Kavya Nair','Cardiology','Cardiology','MBBS, MD, DM Cardiology',14,900,'09:00–14:00','In Consultation',4.9],
  ['DOC-202','Dr. Arun Patel','Orthopedics','Orthopedics','MBBS, MS Orthopedics',12,750,'10:00–16:00','In OP',4.8],
  ['DOC-203','Dr. Leena Shah','General Medicine','General Medicine','MBBS, MD Internal Medicine',10,600,'08:30–13:30','In OP',4.7],
  ['DOC-204','Dr. Riya Das','Pediatrics','Pediatrics','MBBS, MD Pediatrics',9,650,'11:00–17:00','On Break',4.9],
  ['DOC-205','Dr. Omar Khan','Neurology','Neurology','MBBS, MD, DM Neurology',16,1100,'09:30–15:30','Available',4.8],
  ['DOC-206','Dr. Maya Thomas','Dermatology','Dermatology','MBBS, MD Dermatology',8,700,'10:00–16:00','In OP',4.6],
  ['DOC-207','Dr. Vivek Rao','ENT','ENT','MBBS, MS ENT',11,700,'09:00–15:00','Available',4.7],
  ['DOC-208','Dr. Ananya Bose','Ophthalmology','Ophthalmology','MBBS, MS Ophthalmology',13,800,'10:30–16:30','In OP',4.9],
  ['DOC-209','Dr. Farah Ali','Gynecology','Gynecology','MBBS, MS Obstetrics & Gynecology',15,850,'08:30–14:30','On Break',4.8],
  ['DOC-210','Dr. Nikhil Sen','Psychiatry','Psychiatry','MBBS, MD Psychiatry',7,900,'12:00–18:00','Available',4.7],
  ['DOC-211','Dr. Tara Menon','Oncology','Oncology','MBBS, MD, DM Medical Oncology',18,1200,'09:00–15:00','In OP',4.9],
  ['DOC-212','Dr. Dev Malhotra','Gastroenterology','Gastroenterology','MBBS, MD, DM Gastroenterology',14,950,'10:00–16:00','Available',4.8],
  ['DOC-213','Dr. Isha Kapoor','Urology','Urology','MBBS, MS, MCh Urology',12,1000,'09:30–15:30','In OP',4.6],
  ['DOC-214','Dr. Arjun Rao','Pulmonology','Pulmonology','MBBS, MD Respiratory Medicine',10,800,'11:00–17:00','Unavailable',4.7],
  ['DOC-215','Dr. Sameer Kulkarni','Emergency Medicine','Emergency Medicine','MBBS, MD Emergency Medicine',13,500,'24-hour emergency rota','In OP',4.8],
  ['DOC-216','Dr. Meera Joseph','General Medicine','General Medicine','MBBS, DNB Family Medicine',6,550,'08:00–14:00','Available',4.5],
  ['DOC-217','Dr. Aditya Bose','Orthopedics','Orthopedics','MBBS, MS Orthopedics, DNB',9,700,'13:00–19:00','In OP',4.6],
  ['DOC-218','Dr. Zoya Rahman','Cardiology','Cardiology','MBBS, MD Cardiology',8,850,'10:00–16:00','Available',4.8]
].map(([id,name,specialty,department,qualifications,experience,fee,schedule,status,rating]) => ({
  _id:id, name, avatar:name.replace(/^Dr\. /,'').split(/\s+/).map(part=>part[0]).join('').slice(0,2).toUpperCase(), specialty, department, qualifications, experience, fee, schedule, status, opActive:['In OP','In Consultation'].includes(status), rating, nextToken:0, seeded:true
}));

const names = ['Asha Menon','Rohan Das','Meera Iyer','Dev Shah','Nila Rao','Kabir Joshi','Tara Nair','Ishaan Kapoor','Anika Sen','Vikram Patel','Sana Khan','Arjun Bose','Diya Thomas','Neel Malhotra','Mira Joseph','Rehan Ali','Aarav Mehta','Kavya Reddy','Anaya Gupta','Vihaan Roy','Ira Nambiar','Advik Pillai','Sara Fernandes','Kiran Kulkarni','Rhea Sinha','Yash Bhat','Maya Krishnan','Om Prakash','Zara Sheikh','Neil Dutta','Pooja Rao','Ayaan Verma','Tia Das','Rishi Menon','Leah Mathew','Ishan Chawla','Aditi Naidu','Samir Ghosh','Naina Paul','Akhil Nair','Anvi Kapoor','Rohan Iqbal','Mihir Shah','Sia Thomas','Karan Gill','Nisha Bansal','Rahul Bose','Esha Roy','Devika Sen','Farhan Mir','Tanya Joshi','Aditya Rao'];
const patients = names.map((name, index) => ({
  _id:`ER-${1041-index}`, name, age:19+(index*7)%62, phone:`+91 90000 ${String(10000+index).slice(-5)}`,
  description:['Routine check-up','Follow-up visit','Seasonal symptoms','Minor injury','Health consultation'][index%5], severity:['Low','Moderate','Low','Critical'][index%4],
  status:['Waiting','In treatment','In emergency ward','Discharged','In OP queue'][index%5], location:['Central Junction','North Gate','Riverside','Market Square','West End'][index%5],
  arrival:new Date(Date.now()-index*11*60000), history:[], seeded:true
}));

module.exports = { doctors, patients, demoEmail:'demo.patient@pulsepoint.test', demoPassword:'PulsePointDemo!2026', demoPatientName:'Iniya' };
