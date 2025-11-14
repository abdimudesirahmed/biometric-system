function createError(status, message, options = {}) {
  const err = new Error(message);
  err.status = status;
  err.code = options.code;
  err.details = options.details;
  err.expose = status < 500;
  return err;
}

const badRequest = (msg, options) => createError(400, msg || "Bad request", { code: "BAD_REQUEST", ...options });
const unauthorized = (msg, options) => createError(401, msg || "Unauthorized", { code: "UNAUTHORIZED", ...options });
const forbidden = (msg, options) => createError(403, msg || "Forbidden", { code: "FORBIDDEN", ...options });
const notFound = (msg, options) => createError(404, msg || "Not found", { code: "NOT_FOUND", ...options });
const conflict = (msg, options) => createError(409, msg || "Conflict", { code: "CONFLICT", ...options });
const unprocessable = (msg, options) => createError(422, msg || "Unprocessable", { code: "UNPROCESSABLE", ...options });
const serverError = (msg, options) => createError(500, msg || "Server error", { code: "INTERNAL_ERROR", ...options });

module.exports = { createError, badRequest, unauthorized, forbidden, notFound, conflict, unprocessable, serverError };







