const express = require("express");
const router = express.Router();
const pool = require("../db");
const upload = require("../upload");
const { asyncHandler } = require("../middleware/async");
const { badRequest, conflict, notFound, unauthorized } = require("../utils/httpErrors");
const {
  validateBiometricType,
  isPerceptualMatch,
  computeSerializedDescriptors,
  compareSerializedDescriptors,
} = require("../utils/matcher");
const { createSession, invalidateSession } = require("../adminSessions");
const { extractAdminToken } = require("../middleware/adminAuth");

const ALLOWED_TYPES = ["face", "fingerprint", "iris"];

router.post(
  "/register",
  upload.single("biometric"),
  asyncHandler(async (req, res) => {
    const { name, dob, email, type = "face" } = req.body || {};
    if (!name || !email || !type) {
      throw badRequest("Missing required fields: name, email, type");
    }
    if (!ALLOWED_TYPES.includes(type)) {
      throw badRequest("Invalid biometric type", { details: { allowed: ALLOWED_TYPES } });
    }
    if (!req.file) {
      throw badRequest("No biometric image provided");
    }

    const template = req.file.buffer;
    const isValidType = await validateBiometricType(template, type);
    if (!isValidType) {
      throw badRequest(`Uploaded image does not match selected biometric type: expected ${type}`);
    }

    // Enforce global uniqueness among admins for this biometric type
    const existingTemplates = await pool.query(
      `SELECT t.template, a.*
       FROM admin_biometric_templates t
       JOIN admin_users a ON t.admin_id = a.id
       WHERE t.type = $1`,
      [type]
    );

    for (const row of existingTemplates.rows) {
      const { match } = await isPerceptualMatch(template, row.template, {
        maxDistance: type === "face" ? 0.6 : Infinity,
        type,
      });
      if (match) {
        throw conflict("Admin biometric already registered", {
          details: { adminId: row.id, email: row.email },
        });
      }
    }

    let adminId;
    try {
      const existingAdmin = await pool.query(`SELECT id FROM admin_users WHERE email = $1`, [email]);
      if (existingAdmin.rows[0]) {
        throw conflict("Admin email already exists");
      }
      const inserted = await pool.query(
        `INSERT INTO admin_users (name, dob, email) VALUES ($1, $2, $3) RETURNING id`,
        [name.trim(), dob || null, email.trim()]
      );
      adminId = inserted.rows[0].id;
    } catch (err) {
      if (err.code === "23505") {
        throw conflict("Admin email already exists");
      }
      throw err;
    }

    let model = null;
    try {
      model = await computeSerializedDescriptors(template);
    } catch (err) {
      console.warn("Failed to compute admin descriptors:", err.message || err);
      model = null;
    }

    await pool.query(
      `INSERT INTO admin_biometric_templates (admin_id, type, template, model) VALUES ($1, $2, $3, $4)`,
      [adminId, type, template, model]
    );

    res.json({ message: "Admin registered successfully", adminId });
  })
);

router.post(
  "/login",
  upload.single("biometric"),
  asyncHandler(async (req, res) => {
    const { email, type = "face" } = req.body || {};
    if (!email || !type) {
      throw badRequest("Missing required fields: email, type");
    }
    if (!ALLOWED_TYPES.includes(type)) {
      throw badRequest("Invalid biometric type", { details: { allowed: ALLOWED_TYPES } });
    }
    if (!req.file) {
      throw badRequest("No biometric image provided");
    }

    const template = req.file.buffer;
    const isValidType = await validateBiometricType(template, type);
    if (!isValidType) {
      throw badRequest(`Uploaded image does not match selected biometric type: expected ${type}`);
    }

    const dbRow = await pool.query(
      `SELECT t.template, t.model, a.id as admin_id, a.name, a.email
       FROM admin_biometric_templates t
       JOIN admin_users a ON t.admin_id = a.id
       WHERE a.email = $1 AND t.type = $2`,
      [email, type]
    );

    if (!dbRow.rows[0]) {
      throw notFound("Admin or biometric template not found");
    }

    const storedTemplate = dbRow.rows[0].template;
    const storedModel = dbRow.rows[0].model;
    const adminId = dbRow.rows[0].admin_id;
    let match = false;
    let distance = Infinity;
    let matchRatio = 0;

    if (storedModel) {
      try {
        const probeModel = await computeSerializedDescriptors(template);
        const descriptorMatch = compareSerializedDescriptors(probeModel, storedModel);
        match = descriptorMatch.match;
        distance = descriptorMatch.distance;
        matchRatio = descriptorMatch.matchRatio;
      } catch (err) {
        console.warn("Admin descriptor comparison failed, falling back to image matching:", err.message || err);
      }
    }

    if (!match) {
      const imgResult = await isPerceptualMatch(template, storedTemplate, {
        maxDistance: type === "face" ? 0.6 : Infinity,
        type,
      });
      match = imgResult.match;
      distance = imgResult.distance;
      matchRatio = imgResult.matchRatio;
    }

    if (!match) {
      throw unauthorized("Biometric authentication failed");
    }

    const session = createSession(adminId);
    res.json({
      message: "Admin authenticated",
      token: session.token,
      expiresAt: session.expiresAt,
      admin: {
        id: dbRow.rows[0].admin_id,
        name: dbRow.rows[0].name,
        email: dbRow.rows[0].email,
      },
      match: { distance, matchRatio },
    });
  })
);

router.post(
  "/logout",
  asyncHandler(async (req, res) => {
    const token = extractAdminToken(req);
    if (token) {
      invalidateSession(token);
    }
    res.json({ message: "Logged out" });
  })
);

module.exports = router;




