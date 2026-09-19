/**
 * Sync: Postgres Notification -> MySQL pivaldi_mysql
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

  const rows = (
    await pg.query(`
      SELECT id, title, body, data,
             to_char("createdAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "createdAt",
             to_char("updatedAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "updatedAt",
             count
      FROM "Notification"
      ORDER BY id
    `)
  ).rows;

  await my.query('TRUNCATE TABLE Notification');
  for (const r of rows) {
    await my.query(
      `INSERT INTO Notification (id, title, body, data, createdAt, updatedAt, count)
       VALUES (?, ?, ?, CAST(? AS JSON), ?, ?, ?)`,
      [
        r.id,
        r.title,
        r.body,
        r.data == null ? null : JSON.stringify(r.data),
        r.createdAt,
        r.updatedAt,
        r.count,
      ],
    );
  }

  const [[{ c }]] = await my.query('SELECT COUNT(*) AS c FROM Notification');
  console.log(`Synced Notification=${c}`);
  await my.end();
  await pg.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
