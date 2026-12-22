'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');

const config = require('./src/config');
const routes = require('./src/routes');
const { notFoundHandler, errorHandler } = require('./src/middleware/errorHandler');

const app = express();

app.disable('x-powered-by');

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

app.use(routes);

// 404 handler must come after all routes, the error handler last of all.
app.use(notFoundHandler);
app.use(errorHandler);

if (require.main === module) {
  app.listen(config.port, () => {
    // Only non-sensitive values are logged here.
    console.log(`SafeForm backend listening on port ${config.port} (${config.nodeEnv})`);
  });
}

module.exports = app;
