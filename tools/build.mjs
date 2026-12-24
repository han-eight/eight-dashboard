// raw/ の返事を1件ずつ暗号化して docs/d/ に置き、公開用のページ docs/ を組み立てる。
// 暗号化には「かける鍵」（docs/pub.json）だけを使うので、合言葉は要らない。開けるのは合言葉を知る人だけ。
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto';
const R = (...p) => path.join(decodeURIComponent(path.dirname(path.dirname(new URL(import.meta.url).pathname))), ...p);
const stable = (v) => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v);
const pub = crypto.createPublicKey({ key: JSON.parse(fs.readFileSync(R('docs', 'pub.json'), 'utf8')), format: 'jwk' });
// 1件の並び：印4バイト「EDF1」／その場かぎりの公開鍵65／初期値12／暗号文（中身は gzip した JSON）
const seal = (obj) => {
  const e = crypto.createECDH('prime256v1'); e.generateKeys(); const ep = e.getPublicKey();
  const shared = crypto.diffieHellman({ privateKey: crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: e.getPrivateKey().toString('base64url'), x: ep.subarray(1, 33).toString('base64url'), y: ep.subarray(33).toString('base64url') }, format: 'jwk' }), publicKey: pub });
  const key = crypto.createHash('sha256').update(Buffer.concat([shared, ep])).digest(), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([Buffer.from('EDF1'), ep, iv, c.update(zlib.gzipSync(Buffer.from(JSON.stringify(obj)), { level: 9 })), c.final(), c.getAuthTag()]);
};
const nameOf = (key) => crypto.createHash('sha256').update(key).digest('hex').slice(0, 24) + '.enc';
if (process.argv[2] === '--name') { console.log(nameOf(process.argv[3])); process.exit(0); }
const at = process.env.BUILT_AT || new Date().toISOString();
fs.mkdirSync(R('docs', 'd'), { recursive: true });
let n = 0;
if (fs.existsSync(R('raw'))) for (const f of fs.readdirSync(R('raw'))) { if (!f.endsWith('.json')) continue; const d = JSON.parse(fs.readFileSync(R('raw', f), 'utf8')), key = d.tool + '|' + stable(d.args); fs.writeFileSync(R('docs', 'd', nameOf(key)), seal({ key, at: d.at || at, answer: d.answer })); n++; }
// 読み取り先の定義（シートの場所など）も暗号化して置く。定義があるMacでだけ書き直す
if (fs.existsSync(R('defs'))) { const defs = {}; for (const f of fs.readdirSync(R('defs'))) { if (f.startsWith('_') || !f.endsWith('.json')) continue; const s = JSON.parse(fs.readFileSync(R('defs', f), 'utf8')).source; defs[f.replace(/\.json$/, '')] = { connector: s.connector, tool: s.tool, args: s.args }; } if (Object.keys(defs).length) fs.writeFileSync(R('docs', 'd', 'defs.enc'), seal({ defs })); }
const list = fs.readdirSync(R('docs', 'd')).filter((f) => f.endsWith('.enc')).sort();
fs.writeFileSync(R('docs', 'd', 'list.json'), JSON.stringify({ at, files: list }));
// 画面：Claude の画面の中身（src/index.html）を、合言葉の入口つきのページに入れる
const src = fs.readFileSync(R('src', 'index.html'), 'utf8').replace(/<script src="app\.js"><\/script>\s*$/, '');
const v = crypto.createHash('sha1').update(src + fs.readFileSync(R('src', 'app.js')) + fs.readFileSync(R('web', 'dash.js')) + fs.readFileSync(R('web', 'gate.html'))).digest('hex').slice(0, 8);
fs.writeFileSync(R('docs', 'index.html'), fs.readFileSync(R('web', 'gate.html'), 'utf8').replace('<!--DASH-->', () => src).replaceAll('__V__', v));
fs.copyFileSync(R('src', 'app.js'), R('docs', 'app.js')); fs.copyFileSync(R('web', 'dash.js'), R('docs', 'dash.js'));
fs.writeFileSync(R('docs', '.nojekyll'), ''); if (fs.existsSync(R('docs', 'data.enc'))) fs.rmSync(R('docs', 'data.enc'));
console.log('今回暗号化', n, '件 / 置いてあるデータ', list.length, '件 / 時点', at);
