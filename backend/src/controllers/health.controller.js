'use strict';

/** GET /health — liveness probe used to confirm the server is running. */
function getHealth(req, res) {
  res.json({ success: true });
}

module.exports = { getHealth };
