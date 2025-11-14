const express = require("express");
const router = express.Router();
const pool = require("../db");
const multer = require("multer");
const { isPerceptualMatch, validateBiometricType, computeSerializedDescriptors } = require("../utils/matcher");
const { asyncHandler } = require("../middleware/async");
const { badRequest, conflict } = require("../utils/httpErrors");

// Use memory storage so uploaded files are available as buffer
const storage = multer.memoryStorage();
const upload = multer({ storage });

// POST /api/register
router.post("/", upload.single("biometric"), asyncHandler(async (req, res, next) => {
  const { name, dob, email, type } = req.body;

  if (!name || !dob || !email || !type) {
    throw badRequest("Missing required fields: name, dob, email, type");
  }
  const allowed = ["face", "fingerprint", "iris"];
  if (!allowed.includes(type)) {
    throw badRequest("Invalid biometric type", { details: { allowed } });
  }
  if (!req.file) {
    throw badRequest("No biometric image provided");
  }

  const template = req.file.buffer; // The image as a Buffer

  // STRICT VALIDATION: Validate that the uploaded image matches the selected biometric type
  const isValidType = await validateBiometricType(template, type);
  if (!isValidType) {
    throw badRequest(`Uploaded image does not match selected biometric type: expected ${type}`);
  }

  // A) Global uniqueness: reject if biometric already exists for any user of same type
  const existingTemplates = await pool.query(
    `SELECT t.template, u.*
     FROM biometric_templates t
     JOIN users u ON t.user_id = u.id
     WHERE t.type = $1`,
    [type]
  );

  for (let row of existingTemplates.rows) {
    const { match, distance } = await isPerceptualMatch(template, row.template, { 
      maxDistance: type === 'face' ? 0.6 : Infinity, // face-api.js uses 0.6 as default threshold
      type: type 
    });
    if (match) {
      throw conflict("Biometric already registered", { details: { userId: row.id, score: distance } });
    }
  }

  // B) Reuse existing user by email if present; otherwise create
  let userId;
  if (email) {
    const existingUser = await pool.query(
      "SELECT id FROM users WHERE email = $1",
      [email]
    );
    if (existingUser.rows[0]) {
      userId = existingUser.rows[0].id;
      // Ensure user doesn't already have this biometric type
      const hasType = await pool.query(
        "SELECT 1 FROM biometric_templates WHERE user_id = $1 AND type = $2",
        [userId, type]
      );
      if (hasType.rows[0]) {
        throw conflict("User already has biometric of this type");
      }
    } else {
      const userResult = await pool.query(
        "INSERT INTO users (name, dob, email) VALUES ($1, $2, $3) RETURNING id",
        [name, dob, email]
      );
      userId = userResult.rows[0].id;
    }
  } else {
    const userResult = await pool.query(
      "INSERT INTO users (name, dob, email) VALUES ($1, $2, $3) RETURNING id",
      [name, dob, email]
    );
    userId = userResult.rows[0].id;
  }

  // Compute a compact serialized model (descriptors) to store alongside the raw template
  let model = null;
  try {
    model = await computeSerializedDescriptors(template);
  } catch (err) {
    // If descriptor computation fails, log and continue storing the raw template
    console.warn('Failed to compute serialized descriptors for storage:', err.message || err);
    model = null;
  }

  // Insert the biometric template and optional model
  await pool.query(
    "INSERT INTO biometric_templates (user_id, type, template, model) VALUES ($1, $2, $3, $4)",
    [userId, type, template, model]
  );

  const response = { message: "User registered successfully", userId };
  res.json(response);
}));

module.exports = router;
