const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [algorithm, saltHex, hashHex] = String(stored || '').split('$');
  if (algorithm !== 'scrypt' || !saltHex || !hashHex) return false;
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), 64);
  const expected = Buffer.from(hashHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function hashSessionId(id) {
  return crypto.createHash('sha256').update(id).digest('hex');
}

function signedSessionId(id) {
  const secret=process.env.SESSION_SECRET||'pulsepoint-test-session-secret-change-this';
  const signature=crypto.createHmac('sha256',secret).update(id).digest('base64url');
  return `${id}.${signature}`;
}

function verifySessionId(value) {
  if(typeof value!=='string')return null;
  const split=value.lastIndexOf('.');if(split<1)return null;
  const id=value.slice(0,split);const supplied=value.slice(split+1);const expected=signedSessionId(id).slice(split+1);
  const actualBytes=Buffer.from(supplied);const expectedBytes=Buffer.from(expected);
  return actualBytes.length===expectedBytes.length&&crypto.timingSafeEqual(actualBytes,expectedBytes)?id:null;
}

function parseCookies(header = '') {
  const result = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    try { result[key] = decodeURIComponent(part.slice(index + 1).trim()); } catch {}
  }
  return result;
}

module.exports = { hashPassword, verifyPassword, hashSessionId, signedSessionId, verifySessionId, parseCookies };
