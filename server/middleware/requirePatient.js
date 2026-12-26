const { getDatabase } = require('../db');
const { parseCookies, hashSessionId, verifySessionId } = require('../security');

async function requirePatient(request) {
  const sessionId = verifySessionId(parseCookies(request.headers.cookie).pulsepoint_session);
  if (!sessionId) return null;
  const db = getDatabase();
  const session = await db.collection('sessions').findOne({ _id: hashSessionId(sessionId), expiresAt: { $gt: new Date() } });
  if (!session) return null;
  const patient = await db.collection('patients').findOne({ _id: session.patientId, account: true });
  return patient ? { patient, sessionId } : null;
}

module.exports = { requirePatient };
