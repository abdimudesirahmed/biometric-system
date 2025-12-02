const { verifySession } = require("../adminSessions");
const { unauthorized } = require("../utils/httpErrors");

function extractAdminToken(req) {
  const headerToken = req.headers["x-admin-token"] || req.headers["x-admin-key"];
  if (headerToken) {
    return String(headerToken).trim();
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function requireAdmin(req, res, next) {
  const token = extractAdminToken(req);
  const session = verifySession(token);
  if (!session) {
    throw unauthorized("Admin authentication required");
  }
  req.adminId = session.adminId;
  req.adminToken = token;
  next();
}

module.exports = { requireAdmin, extractAdminToken };




