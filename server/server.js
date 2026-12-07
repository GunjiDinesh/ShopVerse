const config = require('./config');
const { openDb } = require('./db');
const { createApp } = require('./app');
const { seed } = require('./seeders/seed');

const db = openDb(config.dbPath);
if (!db.prepare('SELECT 1 FROM users LIMIT 1').get()) { console.log('Empty database - seeding demo data...'); seed(db); }
createApp(db).listen(config.port, () => console.log(`ShopVerse API running on http://localhost:${config.port}`));
