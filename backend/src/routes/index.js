'use strict';

const { Router } = require('express');

const { createAnalyzeFormRoutes } = require('./analyzeForm.routes');
const healthRoutes = require('./health.routes');

/**
 * Builds the root API router.
 */
function createRoutes() {
  const router = Router();

  // Feature routers are mounted here as they are added.
  router.use(healthRoutes);
  router.use('/api', createAnalyzeFormRoutes());

  return router;
}

module.exports = createRoutes;
