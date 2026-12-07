const nodemailer = require('nodemailer');
const config = require('../config');
let transport = null;
if (config.smtp.host && !config.isTest) {
  transport = nodemailer.createTransport({ host: config.smtp.host, port: config.smtp.port, auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined });
}
async function sendMail(to, subject, text) {
  if (!transport) { if (!config.isTest) console.log(`[mail disabled - SMTP not configured] to=${to} subject="${subject}"`); return false; }
  try { await transport.sendMail({ from: config.smtp.from, to, subject, text }); return true; }
  catch (e) { console.error('Mail error:', e.message); return false; }
}
function notify(db, userId, type, title, message, link = null, { email = false } = {}) {
  db.prepare('INSERT INTO notifications(user_id,type,title,message,link) VALUES(?,?,?,?,?)').run(userId, type, title, message, link);
  if (email) { const u = db.prepare('SELECT email FROM users WHERE id=?').get(userId); if (u) sendMail(u.email, title, message); }
}
function broadcast(db, type, title, message, link = null) {
  const ids = db.prepare("SELECT id FROM users WHERE role='customer' AND is_active=1").all();
  const ins = db.prepare('INSERT INTO notifications(user_id,type,title,message,link) VALUES(?,?,?,?,?)');
  db.transaction(() => ids.forEach((u) => ins.run(u.id, type, title, message, link)))();
  return ids.length;
}
module.exports = { notify, broadcast, sendMail };
