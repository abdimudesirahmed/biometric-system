const express = require('express');
const router = express.Router();
const pool = require('../db');
const upload = require('../upload');
const { isPerceptualMatch, validateBiometricType, computeSerializedDescriptors, compareSerializedDescriptors } = require('../utils/matcher');
const { asyncHandler } = require('../middleware/async');
const { badRequest, notFound } = require('../utils/httpErrors');

router.post('/', upload.single('biometric'), asyncHandler(async (req, res, next) => {
    const { email, type } = req.body;

    if (!email || !type) {
        throw badRequest('Missing required fields: email, type');
    }

    const allowed = ["face", "fingerprint", "iris"];
    if (!allowed.includes(type)) {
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

        const dbRow = await pool.query(
            `SELECT t.template, t.model, u.id as user_id
             FROM biometric_templates t
             JOIN users u ON t.user_id = u.id
             WHERE u.email = $1 AND t.type = $2`,
            [email, type]
        );

        if (!dbRow.rows[0]) {
            throw notFound("User not found or biometric template not found for this type");
        }

        const storedTemplate = dbRow.rows[0].template;
        const storedModel = dbRow.rows[0].model;
        const foundUserId = dbRow.rows[0].user_id;

        // Prefer serialized-model matching when available (faster and avoids repeated feature extraction)
        let matchResult = { match: false, distance: Infinity, matchRatio: 0 };
        if (storedModel) {
            try {
                const probeModel = await computeSerializedDescriptors(uploadedTemplate);
                matchResult = compareSerializedDescriptors(probeModel, storedModel);
            } catch (e) {
                console.warn('Serialized model comparison failed, falling back to image matching:', e.message || e);
            }
        }

        // If serialized-model comparison is inconclusive, fall back to image-based matching
        if (!matchResult.match) {
            const maxDistanceThreshold = type === 'face' ? 0.6 : Infinity;
            const imgResult = await isPerceptualMatch(uploadedTemplate, storedTemplate, { maxDistance: maxDistanceThreshold, type });
            matchResult = { match: imgResult.match, distance: imgResult.distance, matchRatio: imgResult.matchRatio };
        }

    // Use values from matchResult
    const { match, distance, matchRatio } = matchResult;

    if (match) {
        // Return full user record (use user id from the DB row)
        const userResult = await pool.query("SELECT * FROM users WHERE id = $1", [foundUserId]);

        // Determine confidence level based on match ratio and distance
        // For face-api.js: lower distance = better match (0.6 is threshold)
        let confidence = 'high';
        if (matchRatio < 0.5 || distance > 0.5) {
            confidence = 'low';
        } else if (matchRatio < 0.7 || distance > 0.4) {
            confidence = 'medium';
        }

        return res.json({ 
            user: userResult.rows[0], 
            score: distance,
            matchRatio: matchRatio,
            confidence: confidence,
            warning: confidence === 'low' ? 'Verification successful but with low confidence. Please verify.' : null
        });
    } else {
        throw notFound(`Biometric verification failed. No match found (distance: ${distance}, match ratio: ${matchRatio}). The uploaded image does not match the registered biometric.`);
    }
}));

module.exports = router;
