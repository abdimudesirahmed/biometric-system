const express = require("express");
const router = express.Router();
const pool = require("../db");
const upload = require("../upload");
const {
  validateBiometricType,
  isPerceptualMatch,
  computeSerializedDescriptors,
  compareSerializedDescriptors,
} = require("../utils/matcher");
const { asyncHandler } = require("../middleware/async");
const { badRequest, notFound } = require("../utils/httpErrors");

const ALLOWED_TYPES = ["face", "fingerprint", "iris"];
const MEALS = ["breakfast", "lunch", "dinner"];

// Simple serving windows (24h clock) in server local time
// Adjust as needed for Jimma University cafeteria schedule
const MEAL_WINDOWS = {
  breakfast: { startHour: 7, endHour: 10 },
  lunch: { startHour: 10, endHour: 17 },
  dinner: { startHour: 17, endHour: 24 },
};

function isWithinWindow(meal, now = new Date()) {
  const config = MEAL_WINDOWS[meal];
  if (!config) return false;
  const ethiopiaHour = (now.getUTCHours() + 3) % 24;
  return ethiopiaHour >= config.startHour && ethiopiaHour < config.endHour;
}

router.post(
  "/",
  upload.single("biometric"),
  asyncHandler(async (req, res) => {
    const { email, type, meal } = req.body || {};

    if (!email || !type || !meal) {
      throw badRequest("Missing required fields: email, type, meal");
    }

    const typeNormalized = String(type).toLowerCase();
    const mealNormalized = String(meal).toLowerCase();

    if (!ALLOWED_TYPES.includes(typeNormalized)) {
      throw badRequest("Invalid biometric type", { details: { allowed: ALLOWED_TYPES } });
    }

    if (!MEALS.includes(mealNormalized)) {
      throw badRequest("Invalid meal", { details: { allowed: MEALS } });
    }

    if (!req.file) {
      throw badRequest("No biometric image provided");
    }

    const now = new Date();
    if (!isWithinWindow(mealNormalized, now)) {
      throw badRequest(`Meal window closed for ${mealNormalized}. Please come at the scheduled time.`);
    }

    const uploadedTemplate = req.file.buffer;

    // Strict type validation
    const isValidType = await validateBiometricType(uploadedTemplate, typeNormalized);
    if (!isValidType) {
      throw badRequest(`Uploaded image does not match selected biometric type: expected ${typeNormalized}`);
    }

    // Load stored template for this student and modality
    const dbRow = await pool.query(
      `SELECT t.template, t.model, u.*
       FROM biometric_templates t
       JOIN users u ON t.user_id = u.id
       WHERE u.email = $1 AND t.type = $2`,
      [email, typeNormalized]
    );

    if (!dbRow.rows[0]) {
      throw notFound("Student or biometric template not found for this type");
    }

    const row = dbRow.rows[0];
    const storedTemplate = row.template;
    const storedModel = row.model;

    let match = false;
    let distance = Infinity;
    let matchRatio = 0;

    // Prefer descriptor-based comparison when possible
    if (storedModel) {
      try {
        const probeModel = await computeSerializedDescriptors(uploadedTemplate);
        const cmp = compareSerializedDescriptors(probeModel, storedModel);
        match = cmp.match;
        distance = cmp.distance;
        matchRatio = cmp.matchRatio;
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn("Check-in descriptor comparison failed, falling back to image match:", err.message || err);
      }
    }

    if (!match) {
      const imgResult = await isPerceptualMatch(uploadedTemplate, storedTemplate, {
        maxDistance: typeNormalized === "face" ? 0.6 : Infinity,
        type: typeNormalized,
      });
      match = imgResult.match;
      distance = imgResult.distance;
      matchRatio = imgResult.matchRatio;
    }

    if (!match) {
      throw badRequest("Biometric verification failed. Access denied.");
    }

    // Enforce one check-in per student per meal per day
    const existingCheckin = await pool.query(
      `
        SELECT id, checked_at
        FROM checkins
        WHERE user_id = $1
          AND meal = $2
          AND DATE(checked_at) = CURRENT_DATE
        LIMIT 1;
      `,
      [row.id, mealNormalized]
    );

    if (existingCheckin.rows[0]) {
      return res.json({
        allowed: false,
        reason: "already_checked_in",
        message: `Already checked in for ${mealNormalized} today`,
        user: {
          id: row.id,
          name: row.name,
          email: row.email,
          dob: row.dob,
        },
        meal: mealNormalized,
        lastCheckinAt: existingCheckin.rows[0].checked_at,
      });
    }

    const insertResult = await pool.query(
      `INSERT INTO checkins (user_id, meal) VALUES ($1, $2) RETURNING id, checked_at`,
      [row.id, mealNormalized]
    );

    return res.json({
      allowed: true,
      message: `Check-in successful for ${mealNormalized}`,
      user: {
        id: row.id,
        name: row.name,
        email: row.email,
        dob: row.dob,
      },
      meal: mealNormalized,
      checkedAt: insertResult.rows[0].checked_at,
      match: { distance, matchRatio },
    });
  })
);

module.exports = router;


