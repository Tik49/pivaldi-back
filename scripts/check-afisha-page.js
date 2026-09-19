require('dotenv').config();
const mysql = require('mysql2/promise');

(async () => {
  const c = await mysql.createConnection({
    host: '127.127.126.26',
    user: 'root',
    database: 'pivaldi_mysql',
  });

  const [pages] = await c.query(`
    SELECT ID, post_title, post_name, post_status, post_type
    FROM wp_posts
    WHERE post_name LIKE '%afish%' OR post_title LIKE '%АФИША%' OR post_title LIKE '%Афиша%'
      AND post_type IN ('page','cms_block','elementor_library')
    ORDER BY post_type, ID
  `);
  console.log('afisha-related posts', pages);

  // page АФИША id 18773 - how it references blocks
  const [[page]] = await c.query(
    `SELECT ID, post_title, post_name, LEFT(post_content, 1500) AS content
     FROM wp_posts WHERE post_name='afisha' OR ID=18773 LIMIT 1`,
  );
  console.log('\npage row', {
    ID: page?.ID,
    title: page?.post_title,
    name: page?.post_name,
    contentPreview: page?.content,
  });

  const [[el]] = await c.query(
    `SELECT LEFT(meta_value, 2000) AS v, CHAR_LENGTH(meta_value) AS len
     FROM wp_postmeta WHERE post_id=? AND meta_key='_elementor_data' LIMIT 1`,
    [page?.ID || 18773],
  );
  console.log('\nelementor len', el?.len);
  console.log('elementor preview', el?.v);

  // look for shortcodes / block ids in elementor
  if (el?.v) {
    const ids = [...el.v.matchAll(/18785|18794|18799|18801|cms_block|woodmart/g)].map(
      (m) => m[0],
    );
    console.log('refs found', [...new Set(ids)]);
  }

  await c.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
