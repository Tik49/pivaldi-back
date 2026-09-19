/**
 * Sync: Postgres Rules + PushDevice -> MySQL
 * Also ensure Notification.id is AUTO_INCREMENT for new broadcasts.
 */
const { Pool } = require('pg');
const mysql = require('mysql2/promise');
require('dotenv').config();

function parsePg(urlStr) {
  const u = new URL(urlStr);
  return {
    host: u.hostname,
    port: Number(u.port || 5432),
    database: u.pathname.replace(/^\//, '').split('?')[0],
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
  };
}

function parseMysql(urlStr) {
  const u = new URL(urlStr);
  return {
    host: u.hostname,
    port: Number(u.port || 3306),
    database: u.pathname.replace(/^\//, ''),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
  };
}

async function main() {
  const pg = new Pool(parsePg(process.env.DATABASE_URL));
  const my = await mysql.createConnection({
    ...parseMysql(process.env.MYSQL_URL),
    dateStrings: true,
  });

  await my.query(`
    CREATE TABLE IF NOT EXISTS Rules (
      id INT NOT NULL PRIMARY KEY,
      text TEXT NOT NULL,
      type ENUM('negative','positive') NOT NULL,
      updatedAt DATETIME(3) NOT NULL,
      createdAt DATETIME(3) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await my.query(`
    CREATE TABLE IF NOT EXISTS PushDevice (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      expoPushToken VARCHAR(512) NOT NULL,
      platform VARCHAR(32) NOT NULL,
      createdAt DATETIME(3) NOT NULL,
      updatedAt DATETIME(3) NOT NULL,
      UNIQUE KEY uq_push_token (expoPushToken)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Allow INSERT without explicit id for new notifications
  await my.query(`
    ALTER TABLE Notification
      MODIFY id INT NOT NULL AUTO_INCREMENT
  `);

  const rules = (
    await pg.query(`
      SELECT id, text, type,
             to_char("updatedAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "updatedAt",
             to_char("createdAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "createdAt"
      FROM "Rules" ORDER BY id
    `)
  ).rows;

  const devices = (
    await pg.query(`
      SELECT id, "expoPushToken", platform,
             to_char("createdAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "createdAt",
             to_char("updatedAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "updatedAt"
      FROM "PushDevice" ORDER BY "createdAt"
    `)
  ).rows;

  await my.query('TRUNCATE TABLE Rules');
  for (const r of rules) {
    await my.query(
      `INSERT INTO Rules (id, text, type, updatedAt, createdAt) VALUES (?, ?, ?, ?, ?)`,
      [r.id, r.text, r.type, r.updatedAt, r.createdAt],
    );
  }

  await my.query('TRUNCATE TABLE PushDevice');
  for (const d of devices) {
    await my.query(
      `INSERT INTO PushDevice (id, expoPushToken, platform, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)`,
      [d.id, d.expoPushToken, d.platform, d.createdAt, d.updatedAt],
    );
  }

  const [[{ c: rc }]] = await my.query('SELECT COUNT(*) AS c FROM Rules');
  const [[{ c: dc }]] = await my.query('SELECT COUNT(*) AS c FROM PushDevice');
  console.log(`Synced Rules=${rc} PushDevice=${dc}`);

  await my.end();
  await pg.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
