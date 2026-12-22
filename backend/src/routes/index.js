'use strict';

const { Router } = require('express');

const healthRoutes = require('./health.routes');

const router = Router();

// Feature routers are mounted here as they are added.
router.use(healthRoutes);

module.exports = router;
