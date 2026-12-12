require('dotenv').config({ quiet: true });
const { createApp } = require('./app');
const { createDb } = require('./db');

const port = process.env.PORT || 3000;
const app = createApp({ db: createDb(process.env.DB_PATH || './data/comments.db'), jwtSecret: process.env.JWT_SECRET });
app.listen(port, () => console.log(`Comment API listening on http://localhost:${port} (UI at the same URL)`));
