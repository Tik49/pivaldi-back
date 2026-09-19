require('dotenv').config();
const mysql = require('mysql2/promise');

(async () => {
  const c = await mysql.createConnection({
    host: '127.127.126.26',
    user: 'root',
    database: 'pivaldi_mysql',
  });

  const blocks = [
    { id: 18785, resto: 'Юрлово', restaurantId: 1 },
    { id: 18794, resto: 'Одинцово', restaurantId: 2 },
    { id: 18799, resto: 'Зеленоград', restaurantId: 3 },
    { id: 18801, resto: 'Мытищи', restaurantId: 4 },
  ];

  for (const b of blocks) {
    const [[row]] = await c.query(
      `SELECT post_content FROM wp_posts WHERE ID=?`,
      [b.id],
    );
    const html = row.post_content || '';

    // Typical pattern: "1 АВГУСТА В 19:30 — DJ NAME" or "1 МАЯ В 19:30 — ..."
    const re =
      /(\d{1,2})\s+([А-ЯA-ZЁ]+)\s+В\s+(\d{1,2}:\d{2})\s*[—\-–]\s*([^<\n]+)/gi;
    const events = [];
    let m;
    while ((m = re.exec(html)) !== null) {
      events.push({
        day: m[1],
        month: m[2],
        time: m[3],
        name: m[4].replace(/&amp;/g, '&').trim(),
      });
    }

    // images near events
    const imgs = [
      ...html.matchAll(
        /src="(https:\/\/pivaldi\.ru\/wp-content\/uploads\/[^"]+)"/g,
      ),
    ].map((x) => x[1]);

    console.log('\n===', b.resto, `cms_block ${b.id}`, '===');
    console.log({
      htmlLen: html.length,
      parsedEvents: events.length,
      images: imgs.length,
      sampleEvents: events.slice(0, 5),
      sampleImages: imgs.slice(0, 3),
    });
  }

  // Compare: is Nest Affiche structured differently?
  const [nest] = await c.query(
    `SELECT id, name, time, photo, restaurantId FROM Affiche WHERE restaurantId=1 ORDER BY time LIMIT 3`,
  );
  console.log('\n=== Nest Affiche table sample (resto 1) ===');
  console.log(nest);

  await c.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
