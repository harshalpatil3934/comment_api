// Vercel serverless entry point. Vercel's filesystem is read-only except /tmp,
// and /tmp is temporary, so data resets on cold starts (fine for a demo).
const { createApp } = require('../src/app');
const { createDb } = require('../src/db');

const dbPath = process.env.DB_PATH || '/tmp/comments.db';
module.exports = createApp({ db: createDb(dbPath), jwtSecret: process.env.JWT_SECRET });
