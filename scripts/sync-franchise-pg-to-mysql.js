/**
 * Sync: Postgres Franchise -> MySQL pivaldi_mysql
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
      SELECT id, photo, "order",
             to_char("updatedAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "updatedAt",
             to_char("createdAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "createdAt"
      FROM "Franchise"
      ORDER BY id
    `)
  ).rows;

  await my.query('TRUNCATE TABLE Franchise');
  for (const r of rows) {
    await my.query(
      'INSERT INTO Franchise (id, photo, `order`, updatedAt, createdAt) VALUES (?, ?, ?, ?, ?)',
      [r.id, r.photo, r.order, r.updatedAt, r.createdAt],
    );
  }

  const [[{ c }]] = await my.query('SELECT COUNT(*) AS c FROM Franchise');
  console.log(`Synced Franchise=${c}`);
  await my.end();
  await pg.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
