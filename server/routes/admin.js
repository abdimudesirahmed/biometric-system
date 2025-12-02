const express = require("express");
const router = express.Router();
const pool = require("../db");
const { asyncHandler } = require("../middleware/async");
const { badRequest, notFound, conflict } = require("../utils/httpErrors");
const { requireAdmin } = require("../middleware/adminAuth");

const ALLOWED_TYPES = ["face", "fingerprint", "iris"];

function parseFilterTypes(queryValue) {
  if (!queryValue) return [];
  const raw = Array.isArray(queryValue) ? queryValue : [queryValue];
  const items = raw
    .join(",")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter((t) => ALLOWED_TYPES.includes(t));
  // Deduplicate while preserving order
  return [...new Set(items)];
}

router.use(requireAdmin);

router.get(
  "/users",
  asyncHandler(async (req, res) => {
    const filterTypes = parseFilterTypes(req.query.types);

    const result = await pool.query(
      `
        SELECT
          u.id,
          u.name,
          u.email,
          u.dob,
          u.status,
          u.status_note,
          u.status_updated_at,
          u.created_at,
          COALESCE(
            json_agg(
              json_build_object(
                'id', t.id,
                'type', t.type,
                'created_at', t.created_at
              )
              ORDER BY t.created_at
            ) FILTER (WHERE t.id IS NOT NULL),
            '[]'
          ) AS biometrics,
          COALESCE(array_agg(DISTINCT t.type) FILTER (WHERE t.id IS NOT NULL), '{}') AS biometric_types
        FROM users u
        LEFT JOIN biometric_templates t ON t.user_id = u.id
        GROUP BY u.id
        ORDER BY u.created_at DESC;
      `
    );

    let users = result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      dob: row.dob,
      created_at: row.created_at,
      status: row.status,
      status_note: row.status_note,
      status_updated_at: row.status_updated_at,
      biometrics: row.biometrics || [],
      biometric_types: row.biometric_types || [],
    }));

    if (filterTypes.length) {
      users = users.filter((user) =>
        filterTypes.every((type) => (user.biometric_types || []).includes(type))
      );
    }

    res.json({ users, count: users.length, filter: filterTypes });
  })
);

router.put(
  "/users/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { name, email, dob } = req.body || {};

    if (!name || !email) {
      throw badRequest("Name and email are required");
    }

    let updatedUser;
    try {
      const result = await pool.query(
        `UPDATE users
         SET name = $1,
             email = $2,
             dob = $3
         WHERE id = $4
         RETURNING id, name, email, dob, created_at`,
        [name.trim(), email.trim(), dob || null, id]
      );

      if (!result.rows[0]) {
        throw notFound("User not found");
      }

      updatedUser = result.rows[0];
    } catch (err) {
      if (err.code === "23505") {
        throw conflict("Email is already in use by another user");
      }
      throw err;
    }

    res.json({ message: "User updated successfully", user: updatedUser });
  })
);

router.delete(
  "/users/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const result = await pool.query(
      `DELETE FROM users WHERE id = $1 RETURNING id`,
      [id]
    );

    if (!result.rows[0]) {
      throw notFound("User not found");
    }

    res.json({ message: "User deleted successfully" });
  })
);

router.patch(
  "/users/:id/status",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status, note } = req.body || {};
    const allowedStatuses = ["pending", "approved", "rejected"];
    if (!status || !allowedStatuses.includes(status)) {
      throw badRequest("Invalid status", { details: { allowed: allowedStatuses } });
    }
    const result = await pool.query(
      `UPDATE users
       SET status = $1,
           status_note = $2,
           status_updated_at = NOW()
       WHERE id = $3
       RETURNING id, name, email, status, status_note, status_updated_at`,
      [status, note || null, id]
    );
    if (!result.rows[0]) {
      throw notFound("User not found");
    }
    res.json({ message: "Status updated", user: result.rows[0] });
  })
);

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

router.post(
  "/announcements",
  asyncHandler(async (req, res) => {
    const { title, body } = req.body || {};
    if (!title || !body) {
      throw badRequest("Title and body are required");
    }
    const result = await pool.query(
      `INSERT INTO announcements (title, body) VALUES ($1, $2) RETURNING id, title, body, created_at`,
      [title.trim(), body.trim()]
    );
    res.json({ message: "Announcement published", announcement: result.rows[0] });
  })
);

router.delete(
  "/announcements/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const result = await pool.query(`DELETE FROM announcements WHERE id = $1 RETURNING id`, [id]);
    if (!result.rows[0]) {
      throw notFound("Announcement not found");
    }
    res.json({ message: "Announcement removed" });
  })
);

module.exports = router;

