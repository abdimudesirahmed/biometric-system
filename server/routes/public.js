const express = require("express");
const router = express.Router();
const pool = require("../db");
const { asyncHandler } = require("../middleware/async");
const { badRequest } = require("../utils/httpErrors");

router.get(
  "/announcements",
  asyncHandler(async (req, res) => {
    const result = await pool.query(
      `SELECT id, title, body, created_at
       FROM announcements
       ORDER BY created_at DESC`
    );
    res.json({ announcements: result.rows });
  })
);

router.get(
  "/users/status",
  asyncHandler(async (req, res) => {
    const { email } = req.query || {};
    if (!email) {
      throw badRequest("Email required");
    }
    const result = await pool.query(
      `SELECT id, name, email, status, status_note, status_updated_at
       FROM users
       WHERE email = $1`,
      [email.trim()]
    );
    if (!result.rows[0]) {
      return res.json({ user: null });
    }
    res.json({ user: result.rows[0] });
  })
);

module.exports = router;

