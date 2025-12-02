const express = require("express");
const router = express.Router();
const pool = require("../db");
const { asyncHandler } = require("../middleware/async");
const { notFound } = require("../utils/httpErrors");

router.get(
  "/users/:id/face-photo",
  asyncHandler(async (req, res) => {
    const userId = req.params.id;
    const result = await pool.query(
      `SELECT template FROM biometric_templates
       WHERE user_id = $1 AND type = 'face'
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId]
    );

    if (!result.rows[0]) {
      throw notFound("Face photo not available for this user");
    }

    const buffer = result.rows[0].template;
    res.setHeader("Content-Type", "image/jpeg");
    res.send(buffer);
  })
);

module.exports = router;

