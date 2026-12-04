const express = require('express');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// Appearance and reminder preferences are intentionally stored on the user's device.
// This endpoint supplies the account-level settings context without pretending those
// device-only preferences are synchronized to the server.
router.get('/', (req, res) => {
  res.json({
    account: { id: req.user._id, name: req.user.name, email: req.user.email },
    preferences: { storage: 'device', syncedToAccount: false },
    availableControls: ['appearance', 'accent', 'reminders', 'privacy', 'account']
  });
});

module.exports = router;
