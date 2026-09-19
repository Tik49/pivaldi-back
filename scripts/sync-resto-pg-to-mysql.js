/**
 * One-time sync: Postgres Restaurant/Delivery/WorkingHour -> MySQL pivaldi_mysql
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

  const restos = (
    await pg.query(`
      SELECT id, name, address, phone::text AS phone, "isFranchise", restoplace, tour3d,
             to_char("updatedAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "updatedAt",
             to_char("createdAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "createdAt",
             "order"
      FROM "Restaurant" ORDER BY id`)
  ).rows;
  const deliveries = (
    await pg.query(`
      SELECT id, "restaurantId", photo, name, slug, link,
             to_char("updatedAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "updatedAt",
             to_char("createdAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "createdAt",
             phone::text AS phone
      FROM "Delivery" ORDER BY id`)
  ).rows;
  const hours = (
    await pg.query(`
      SELECT id, day, "openTime", "closeTime", "isClosed", type,
             to_char("updatedAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "updatedAt",
             to_char("createdAt", 'YYYY-MM-DD HH24:MI:SS.MS') AS "createdAt"
      FROM "WorkingHour" ORDER BY id`)
  ).rows;

  await my.query('SET FOREIGN_KEY_CHECKS=0');
  await my.query('TRUNCATE TABLE Delivery');
  await my.query('TRUNCATE TABLE WorkingHour');
  await my.query('TRUNCATE TABLE Restaurant');

  for (const r of restos) {
    await my.query(
      `INSERT INTO Restaurant (id, name, address, phone, isFranchise, restoplace, tour3d, updatedAt, createdAt, \`order\`)
       VALUES (?, ?, ?, ?, ?, CAST(? AS JSON), ?, ?, ?, ?)`,
      [
        r.id,
        r.name,
        r.address,
        r.phone,
        r.isFranchise ? 1 : 0,
        JSON.stringify(r.restoplace),
        r.tour3d,
        r.updatedAt,
        r.createdAt,
        r.order,
      ],
    );
  }

  for (const d of deliveries) {
    await my.query(
      `INSERT INTO Delivery (id, restaurantId, photo, name, slug, link, updatedAt, createdAt, phone)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        d.id,
        d.restaurantId,
        d.photo,
        d.name,
        d.slug,
        d.link,
        d.updatedAt,
        d.createdAt,
        d.phone,
      ],
    );
  }

  for (const h of hours) {
    await my.query(
      `INSERT INTO WorkingHour (id, day, openTime, closeTime, isClosed, type, updatedAt, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        h.id,
        h.day,
        h.openTime,
        h.closeTime,
        h.isClosed ? 1 : 0,
        h.type,
        h.updatedAt,
        h.createdAt,
      ],
    );
  }

  await my.query('SET FOREIGN_KEY_CHECKS=1');

  const [[{ c: rc }]] = await my.query('SELECT COUNT(*) AS c FROM Restaurant');
  const [[{ c: dc }]] = await my.query('SELECT COUNT(*) AS c FROM Delivery');
  const [[{ c: hc }]] = await my.query('SELECT COUNT(*) AS c FROM WorkingHour');
  console.log(`Synced Restaurant=${rc} Delivery=${dc} WorkingHour=${hc}`);
  console.log('sample updatedAt', restos[0]?.updatedAt);

  await pg.end();
  await my.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
