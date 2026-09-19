const mysql = require('mysql2/promise');

(async () => {
  const c = await mysql.createConnection({
    host: '127.127.126.26',
    user: 'root',
    database: 'pivaldi_mysql',
  });
  const [rows] = await c.query(
    "SELECT meta_value FROM wp_postmeta WHERE post_id=7651 AND meta_key='_elementor_data' LIMIT 1",
  );
  const data = JSON.parse(rows[0].meta_value);
  let gallery = null;

  const walk = (nodes) => {
    for (const n of nodes || []) {
      if (n.widgetType === 'wd_images_gallery' && !gallery) {
        gallery = n.settings;
      }
      walk(n.elements);
    }
  };
  walk(data);

  const ids = (gallery.ids || []).map((x) => x.id);
  const [atts] = await c.query(
    `SELECT ID, post_title, post_excerpt, post_content, guid
     FROM wp_posts WHERE ID IN (${ids.map(() => '?').join(',')})`,
    ids,
  );
  const [alts] = await c.query(
    `SELECT post_id, meta_value FROM wp_postmeta
     WHERE meta_key='_wp_attachment_image_alt' AND post_id IN (${ids.map(() => '?').join(',')})`,
    ids,
  );

  const byId = Object.fromEntries(atts.map((a) => [a.ID, a]));
  const altById = Object.fromEntries(alts.map((a) => [a.post_id, a.meta_value]));

  console.log('on_click:', gallery.on_click);
  console.log('custom_links:', JSON.stringify(gallery.custom_links, null, 2));
  console.log('slides:', gallery.ids.length);
  for (const img of gallery.ids) {
    const att = byId[img.id];
    console.log({
      id: img.id,
      url: img.url,
      title: att?.post_title,
      alt: altById[img.id],
      excerpt: att?.post_excerpt,
    });
  }
  await c.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
