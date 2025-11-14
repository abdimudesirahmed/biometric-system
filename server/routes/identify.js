const express = require("express");
const router = express.Router();
const pool = require("../db");
const upload = require("../upload");
const { isPerceptualMatch, validateBiometricType, computeSerializedDescriptors, compareSerializedDescriptors } = require("../utils/matcher");
const { asyncHandler } = require("../middleware/async");
const { badRequest } = require("../utils/httpErrors");

router.post("/", upload.single("biometric"), asyncHandler(async (req, res, next) => {
    const { type } = req.body;

    const allowed = ["face", "fingerprint", "iris"];
    if (!type || !allowed.includes(type)) {
      throw badRequest("Invalid biometric type", { details: { allowed } });
    }
    if (!req.file) {
      throw badRequest("No biometric image provided");
    }

    const uploadedTemplate = req.file.buffer;

    // STRICT VALIDATION: Validate that the uploaded image matches the selected biometric type
    const isValidType = await validateBiometricType(uploadedTemplate, type);
    if (!isValidType) {
      throw badRequest(`Uploaded image does not match selected biometric type: expected ${type}`);
    }

    // Fetch all templates of this type (excluding WebAuthn references)
    const templates = await pool.query(
      `SELECT t.id, t.template, t.type, u.*
       FROM biometric_templates t
       JOIN users u ON t.user_id = u.id
       WHERE t.type = $1`,
      [type]
    );

    // eslint-disable-next-line no-console
    console.log(`Identifying ${type} - found ${templates.rows.length} templates in database`);

    // Check for a match (choose best by smallest distance and highest match ratio)
    let best = { distance: Number.POSITIVE_INFINITY, matchRatio: 0, user: null, match: false };
    let processedCount = 0;
    
    for (let row of templates.rows) {
      try {
        // Prefer serialized-model matching when available
        let match = false;
        let distance = Infinity;
        let matchRatio = 0;
        if (row.model) {
          try {
            const probe = await computeSerializedDescriptors(uploadedTemplate);
            const r = compareSerializedDescriptors(probe, row.model);
            match = !!r.match;
            distance = r.distance;
            matchRatio = r.matchRatio;
          } catch (err) {
            console.warn('Serialized compare failed for user', row.id, err.message || err);
          }
        }
        // Fallback to image-based matching if no model or inconclusive
        if (!match) {
          const maxDistanceThreshold = type === 'face' ? 0.6 : Infinity;
          const r2 = await isPerceptualMatch(uploadedTemplate, row.template, { maxDistance: maxDistanceThreshold, type });
          match = r2.match;
          distance = r2.distance;
          matchRatio = r2.matchRatio;
        }
        processedCount++;
        
        // Track the best match (prefer higher match ratio, then lower distance)
        if (matchRatio > best.matchRatio || (matchRatio === best.matchRatio && distance < best.distance)) {
          best = { distance, matchRatio, user: row, match };
          console.log(`New best match: User ${row.id} (${row.name}) with distance ${distance}, match ratio ${matchRatio}`);
        }

      } catch (matchError) {
        console.warn(`Failed to process template for user ${row.id} (${row.name}):`, matchError.message);
        continue;
      }
    }

    // eslint-disable-next-line no-console
    console.log(`Identification complete - Processed: ${processedCount}, Best distance: ${isFinite(best.distance) ? best.distance : 'N/A'}, Best match ratio: ${best.matchRatio}`);

    // Return the best match only AFTER checking all users
    // For face-api.js: lower distance = better match (0.6 is threshold)
    const matchThreshold = type === 'face' ? 0.6 : Infinity;
    const minMatchRatio = 0.5; // Minimum match ratio to consider it a match (0.5 = 50% similarity)
    if (best.user && best.match && best.distance <= matchThreshold && best.matchRatio >= minMatchRatio) {
      console.log(`✓ Final match found: User ${best.user.name} (ID: ${best.user.id}), Distance: ${best.distance}, Match Ratio: ${best.matchRatio}`);
      return res.json({
        matchFound: true,
        user: best.user,
        score: best.distance,
        matchRatio: best.matchRatio,
        processedTemplates: processedCount
      });
    }

    if (best.user && isFinite(best.distance)) {
      return res.json({
        matchFound: false,
        message: 'No match within threshold. Please register as a new user.',
        bestScore: best.distance,
        bestMatchRatio: best.matchRatio,
        processedTemplates: processedCount
      });
    }

    console.log(`No match found - Processed: ${processedCount}`);
    
    return res.json({
      matchFound: false,
      message: "No match found. Please register as a new user.",
      bestScore: null,
      processedTemplates: processedCount
    });
}));

module.exports = router;
