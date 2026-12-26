(() => {
  if(typeof fetch!=='function')return;
  const endpoint=()=>`/api/demo/state?view=${typeof currentRole==='string'&&currentRole==='doctor'?'doctor':'admin'}`;
  const request=async(path,options={})=>{
    const response=await fetch(path,{...options,headers:{...(options.body?{'content-type':'application/json'}:{}),...(options.headers||{})}});
    const body=await response.json().catch(()=>({}));if(!response.ok)throw new Error(body.error||'Dashboard could not sync with MongoDB.');return body;
  };
  function apply(snapshot){
    if(typeof state==='undefined'||!snapshot)return;
    const patients=snapshot.patients.map(person=>({id:person._id,name:person.name,age:person.age,contact:'Demo profile',description:person.description||'Demo visit',severity:person.severity||'Low',location:person.location||'—',status:person.status||'Waiting',arrival:new Date(person.arrival||person.createdAt||Date.now()).getTime(),history:Array.isArray(person.history)?person.history:[],doctorId:person.doctorId||null,token:person.token||null,queueJoinedAt:person.queueJoinedAt?new Date(person.queueJoinedAt).getTime():null}));
    const appointments=snapshot.appointments.map(appointment=>({id:appointment._id,patientId:appointment.patientId,patientName:appointment.patientName,doctorId:appointment.doctorId,time:new Date(appointment.date||Date.now()).getTime(),status:appointment.status,reason:appointment.reason||'Consultation',token:appointment.token||null}));
    for(const appointment of appointments){const person=patients.find(patient=>patient.id===appointment.patientId);if(!person)continue;if(appointment.status==='Checked in'){person.status='In OP queue';person.doctorId=appointment.doctorId;person.token=appointment.token;person.queueJoinedAt=appointment.time}if(appointment.status==='In Consultation'){person.status='In Consultation';person.doctorId=appointment.doctorId}}
    state.patients=patients;state.appointments=appointments;state.doctors=snapshot.doctors.map(doctor=>({...doctor,id:doctor.id,availability:doctor.status,currentPatientId:appointments.find(a=>a.doctorId===doctor.id&&a.status==='In Consultation')?.patientId||null}));
    if(typeof refreshRecordIndexes==='function')refreshRecordIndexes();
    if(typeof render==='function')render();
  }
  async function refresh(){try{const snapshot=await request(endpoint());apply(snapshot);return snapshot}catch(error){if(document.body.classList.contains('show-dashboard'))console.warn('MongoDB dashboard sync failed:',error.message);return null}}
  function toastError(message){const host=document.getElementById('toasts');if(!host)return;const item=document.createElement('div');item.className='toast toast-error';item.textContent=message;host.append(item);setTimeout(()=>item.remove(),3500)}
  async function syncAction(action,id,button){
    try{
      const currentDoctor=typeof currentDoctorId==='string'?currentDoctorId:null;
      if(['toggle-op','admin-toggle-op'].includes(action)){
        const doctorId=action==='admin-toggle-op'?id:currentDoctor;const doctor=state.doctors.find(entry=>entry.id===doctorId);if(!doctor)return;
        await request(`/api/demo/doctors/${encodeURIComponent(doctorId)}/status`,{method:'PATCH',body:JSON.stringify({status:doctor.status})});
      }
      if(action==='start-consultation'){
        const doctor=state.doctors.find(entry=>entry.id===currentDoctor);const person=state.patients.find(entry=>entry.id===doctor?.currentPatientId);const appointment=state.appointments.find(entry=>entry.doctorId===currentDoctor&&entry.patientId===person?.id&&['Checked in','In Consultation'].includes(entry.status));if(appointment&&appointment.status==='Checked in')await request(`/api/demo/appointments/${encodeURIComponent(appointment.id)}/call`,{method:'POST',body:'{}'});
      }
      if(action==='set-doctor-status'){
        if(currentDoctor)await request(`/api/demo/doctors/${encodeURIComponent(currentDoctor)}/status`,{method:'PATCH',body:JSON.stringify({status:button?.dataset.status||'Available'})});
      }
      if(action==='open-register')return;
      await refresh();
    }catch(error){toastError(error.message);await refresh()}
  }
  document.addEventListener('click',event=>{const button=event.target.closest('[data-action]');if(!button)return;const action=button.dataset.action;if(['toggle-op','admin-toggle-op','set-doctor-status','start-consultation'].includes(action))setTimeout(()=>syncAction(action,button.dataset.id,button),0)});
  document.addEventListener('pulsepoint:staff-authenticated',()=>refresh());
  document.addEventListener('pulsepoint:doctor-changed',()=>refresh());
  document.addEventListener('submit',async event=>{
    if(event.target.id==='patientForm'){
      if(typeof currentRole==='undefined'||currentRole!=='admin')return;const fields=Object.fromEntries(new FormData(event.target));setTimeout(async()=>{try{await request('/api/demo/patients',{method:'POST',body:JSON.stringify(fields)});await refresh()}catch(error){toastError(error.message)}},0);
    }
    if(event.target.id==='consultationForm'){
      const fields=Object.fromEntries(new FormData(event.target));const doctorId=typeof currentDoctorId==='string'?currentDoctorId:null;const appointment=state.appointments.find(entry=>entry.doctorId===doctorId&&entry.patientId===fields.patientId&&(entry.status==='In Consultation'||entry.status==='Completed'));if(appointment)setTimeout(async()=>{try{await request(`/api/demo/appointments/${encodeURIComponent(appointment.id)}/consultation-complete`,{method:'POST',body:JSON.stringify(fields)});await refresh()}catch(error){toastError(error.message)}},0);
    }
    if(event.target.id==='scheduleForm'){
      const fields=Object.fromEntries(new FormData(event.target));const doctorId=typeof currentDoctorId==='string'?currentDoctorId:null;if(doctorId)setTimeout(async()=>{try{await request(`/api/demo/doctors/${encodeURIComponent(doctorId)}`,{method:'PATCH',body:JSON.stringify({schedule:`${fields.start}–${fields.end}`})});await refresh()}catch(error){toastError(error.message)}},0);
    }
  });
  refresh();setInterval(()=>{if(document.visibilityState!=='hidden'&&document.body.classList.contains('show-dashboard'))refresh()},10000);
})();
