const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function validatePatient(input) {
  const errors = [];
  const name = String(input.name || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const password = String(input.password || '');
  if (name.length < 2 || name.length > 70) errors.push('Enter a name between 2 and 70 characters.');
  if (!emailPattern.test(email) || email.length > 160) errors.push('Enter a valid email address.');
  if (password.length < 8 || password.length > 128) errors.push('Password must be 8–128 characters.');
  const age = Number(input.age);
  if (!Number.isInteger(age) || age < 0 || age > 120) errors.push('Enter an age from 0 to 120.');
  return { errors, value: { name, email, age, phone: String(input.phone || '').trim().slice(0, 30), allergies: String(input.allergies || '').trim().slice(0, 500), conditions: String(input.conditions || '').trim().slice(0, 500), medications: String(input.medications || '').trim().slice(0, 500) } };
}
function safePatient(patient) {
  if (!patient) return null;
  return { id: patient._id, name: patient.name, email: patient.email, age: patient.age, phone: patient.phone || '', allergies: patient.allergies || '', conditions: patient.conditions || '', medications: patient.medications || '' };
}
module.exports = { validatePatient, safePatient };
