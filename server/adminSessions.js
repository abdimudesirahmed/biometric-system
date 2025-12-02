const crypto = require("crypto");

const DEFAULT_TTL_MS = 1000 * 60 * 60; // 1 hour
const sessions = new Map();

function generateToken() {
  return crypto.randomBytes(32).toString("hex");
}

function createSession(adminId, ttl = DEFAULT_TTL_MS) {
  const token = generateToken();
  const expiresAt = Date.now() + ttl;
  sessions.set(token, { adminId, expiresAt });
  return { token, expiresAt };
}

function verifySession(token) {
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  return session;
}

function invalidateSession(token) {
  if (!token) return;
  sessions.delete(token);
}

module.exports = {
  createSession,
  verifySession,
  invalidateSession,
};




