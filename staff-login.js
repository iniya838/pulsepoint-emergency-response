'use strict';
const form=document.getElementById('staffLoginForm');
const roleField=document.getElementById('staffRole');
const passwordField=document.getElementById('staffPassword');
const errorField=document.getElementById('loginError');
const requestedRole=new URLSearchParams(location.search).get('role');
if(['admin','doctor'].includes(requestedRole))roleField.value=requestedRole;
form.addEventListener('submit',async event=>{
  event.preventDefault();errorField.textContent='';
  try{
    const response=await fetch('/api/demo/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({role:roleField.value,password:passwordField.value})});
    const result=await response.json();if(!response.ok)throw new Error(result.error||'Sign in failed.');
    location.assign(`/?role=${encodeURIComponent(result.role)}`);
  }catch(error){errorField.textContent=error.message||'Could not connect to the dashboard.';}
});
