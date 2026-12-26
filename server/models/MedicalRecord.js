function safeRecord(record) {
  return { id: record._id, doctorId: record.doctorId, appointmentId: record.appointmentId, department: record.department, date: record.date, diagnosis: record.diagnosis, prescription: record.prescription || '', notes: record.notes || '' };
}
module.exports = { safeRecord };
