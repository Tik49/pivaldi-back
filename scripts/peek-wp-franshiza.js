const { execFileSync } = require('child_process');

const mysql = 'D:\\OSPanell\\modules\\MySQL-8.0\\bin\\mysql.exe';
const q = (sql) =>
  execFileSync(
    mysql,
    ['-h', '127.127.126.26', '-P', '3306', '-u', 'root', 'pivaldi_mysql', '-N', '-r', '-e', sql],
    { encoding: 'utf8', maxBuffer: 30 * 1024 * 1024 },
  );

console.log('=== page ===');
console.log(
  q(
    "SELECT ID, post_title, post_name, post_type, post_status FROM wp_posts WHERE ID=10661 OR post_name='franshiza';",
  ),
);

console.log('=== Franchise table ===');
console.log(q('SELECT id, photo, `order` FROM Franchise ORDER BY `order`;'));

const raw = q(
  "SELECT meta_value FROM wp_postmeta WHERE post_id=10661 AND meta_key='_elementor_data' LIMIT 1;",
);
const s = raw.replace(/\\\//g, '/');
console.log('elementor len', s.length);

const images = [
  ...new Set(
    [...s.matchAll(/"url":"(https:\/\/pivaldi\.ru\/wp-content\/uploads\/[^"]+)"/g)].map((m) => m[1]),
  ),
];
console.log('=== elementor image urls ===');
images.forEach((u, i) => console.log(`${i + 1}. ${u}`));

// Prefer full-size (drop -WxH) and keep likely gallery photos
const full = images
  .map((u) => u.replace(/-\d+x\d+(\.(?:jpe?g|png|webp|gif))$/i, '$1'))
  .filter((u, i, arr) => arr.indexOf(u) === i);

console.log('=== unique full-size ===');
full.forEach((u, i) => console.log(`${i + 1}. ${u}`));
