const DOCTOR_STATUSES = ['Available', 'In OP', 'In Consultation', 'On Break', 'Unavailable'];
function safeDoctor(doctor, queueCount = 0) {
  return { id: doctor._id, name: doctor.name, avatar: doctor.avatar, qualifications: doctor.qualifications, experience: doctor.experience, department: doctor.department, specialty: doctor.specialty, fee: doctor.fee, schedule: doctor.schedule, status: doctor.status, opActive: doctor.opActive, rating: doctor.rating, queueCount };
}
module.exports = { DOCTOR_STATUSES, safeDoctor };
