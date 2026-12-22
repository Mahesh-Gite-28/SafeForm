'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');

const config = require('./src/config');
const createRoutes = require('./src/routes');
const { notFoundHandler, errorHandler } = require('./src/middleware/errorHandler');

/**
 * Creates a fresh Express application instance (used both for the live server
 * and for isolated integration tests with independent rate-limiter stores).
 */
function createApp(options = {}) {
  const app = express();

  app.disable('x-powered-by');

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));

  app.use(createRoutes(options));

  // 404 handler must come after all routes, the error handler last of all.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

if (require.main === module) {
  app.listen(config.port, () => {
    // Only non-sensitive values are logged here.
    console.log(`SafeForm backend listening on port ${config.port} (${config.nodeEnv})`);
  });
}

module.exports = app;
module.exports.createApp = createApp;
