const { execFileSync } = require('child_process');

const mysql = 'D:\\OSPanell\\modules\\MySQL-8.0\\bin\\mysql.exe';
const raw = execFileSync(
  mysql,
  [
    '-h',
    '127.127.126.26',
    '-P',
    '3306',
    '-u',
    'root',
    'pivaldi_mysql',
    '-N',
    '-r',
    '-e',
    "SELECT meta_value FROM wp_postmeta WHERE post_id=13860 AND meta_key='_elementor_data' LIMIT 1;",
  ],
  { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 },
);

const s = raw.replace(/\\\//g, '/');

const pairs = [];
const re =
  /"image":\{"url":"(https:\/\/pivaldi\.ru\/wp-content\/uploads\/[^"]+)","id":(\d+)[\s\S]*?"link":\{"url":"(https:\/\/[^"]+)"/g;
let m;
while ((m = re.exec(s))) {
  pairs.push({ photo: m[1], attachmentId: Number(m[2]), link: m[3] });
}

console.log('=== image+link pairs from WP Elementor (page 13860) ===');
pairs.forEach((p, i) => {
  const name = p.photo.split('/').pop();
  console.log(`${i + 1}. ${name}`);
  console.log(`   photo: ${p.photo}`);
  console.log(`   link:  ${p.link.slice(0, 120)}...`);
});

console.log('\nUnique logos:');
[...new Set(pairs.map((p) => p.photo))].forEach((u) => console.log(u));
