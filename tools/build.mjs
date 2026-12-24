// raw/ の返事をまとめて暗号化し、公開用のフォルダ docs/ を作る。
// 使い方: DASH_PASS='合言葉' node tools/build.mjs     （合言葉はファイルに書かない）
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto';
const R = (...p) => path.join(decodeURIComponent(path.dirname(path.dirname(new URL(import.meta.url).pathname))), ...p);
import { execFileSync } from 'node:child_process';
// 合言葉は、環境変数 DASH_PASS か、このMacのキーチェーン（eight-dashboard-pass）から読む。ファイルには書かない。
const keychain = () => { try { return execFileSync('security', ['find-generic-password', '-a', 'eight-dashboard', '-s', 'eight-dashboard-pass', '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\n$/, ''); } catch (e) { return ''; } };
const pass = process.env.DASH_PASS || keychain();
if ([...pass].length < 12) { console.error('合言葉が無いか、12文字より短いです。キーチェーンに12文字以上で入れてください。'); process.exit(1); }
const stable = (v) => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v);
let defs = {}, answers = {};
// 前回公開した data.enc を同じ合言葉で開いて土台にする（過去の月のデータと、読み取り先の定義を引き継ぐ。クラウドには raw/ も defs/ も無いため）
const openOld = () => {
  const f = fs.readFileSync(R('docs', 'data.enc')); if (f.subarray(0, 4).toString() !== 'EDB1') throw new Error('形が違います');
  const k = crypto.pbkdf2Sync(Buffer.from(pass.normalize('NFKC')), f.subarray(4, 20), f.readUInt32BE(20), 32, 'sha256');
  const d = crypto.createDecipheriv('aes-256-gcm', k, f.subarray(24, 36)); d.setAuthTag(f.subarray(f.length - 16));
  return JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(f.subarray(36, f.length - 16)), d.final()])));
};
if (fs.existsSync(R('docs', 'data.enc'))) {
  try { const old = openOld(); defs = old.defs; answers = old.answers; }
  catch (e) { console.error('前回の data.enc を今の合言葉で開けませんでした。合言葉が違うか、ファイルが壊れています。' + (process.env.DASH_FRESH === '1' ? '（DASH_FRESH=1 なので作り直します）' : '中止します。')); if (process.env.DASH_FRESH !== '1') process.exit(1); }
}
if (process.argv[2] === '--unpack') {
  // 読む一覧を作るために、定義と、取れているデータの「どれを持っているか」だけを書き出す（数字そのものは書き出さない）
  fs.mkdirSync(R('defs'), { recursive: true });
  for (const [id, d] of Object.entries(defs)) fs.writeFileSync(R('defs', id + '.json'), JSON.stringify({ source: d }));
  fs.writeFileSync(R('defs', '_have.json'), JSON.stringify(Object.keys(answers)));
  console.log('定義', Object.keys(defs).length, '件 / 持っているデータ', Object.keys(answers).length, '件'); process.exit(0);
}
if (fs.existsSync(R('defs'))) for (const f of fs.readdirSync(R('defs'))) { if (f.startsWith('_')) continue; const d = JSON.parse(fs.readFileSync(R('defs', f), 'utf8')); defs[f.replace(/\.json$/, '')] = { connector: d.source.connector, tool: d.source.tool, args: d.source.args }; }
if (fs.existsSync(R('raw'))) for (const f of fs.readdirSync(R('raw'))) { if (!f.endsWith('.json')) continue; const d = JSON.parse(fs.readFileSync(R('raw', f), 'utf8')); answers[d.tool + '|' + stable(d.args)] = d.answer; }
const builtAt = process.env.BUILT_AT || new Date().toISOString();
const plain = zlib.gzipSync(Buffer.from(JSON.stringify({ builtAt, defs, answers })), { level: 9 });
const IT = 600000, salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), it = Buffer.alloc(4); it.writeUInt32BE(IT);
const key = crypto.pbkdf2Sync(Buffer.from(pass.normalize('NFKC')), salt, IT, 32, 'sha256');
const c = crypto.createCipheriv('aes-256-gcm', key, iv), body = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);
fs.mkdirSync(R('docs'), { recursive: true });
fs.writeFileSync(R('docs', 'data.enc'), Buffer.concat([Buffer.from('EDB1'), salt, it, iv, body]));
// 画面：Claude の画面の中身（src/index.html）を、合言葉の入口つきのページに入れる
const src = fs.readFileSync(R('src', 'index.html'), 'utf8').replace(/<script src="app\.js"><\/script>\s*$/, '');
const v = crypto.createHash('sha1').update(src + fs.readFileSync(R('src', 'app.js')) + fs.readFileSync(R('web', 'dash.js'))).digest('hex').slice(0, 8);
fs.writeFileSync(R('docs', 'index.html'), fs.readFileSync(R('web', 'gate.html'), 'utf8').replace('<!--DASH-->', () => src).replaceAll('__V__', v));
fs.copyFileSync(R('src', 'app.js'), R('docs', 'app.js')); fs.copyFileSync(R('web', 'dash.js'), R('docs', 'dash.js'));
fs.writeFileSync(R('docs', '.nojekyll'), '');
console.log('データ', Object.keys(answers).length, '件 / data.enc', (fs.statSync(R('docs', 'data.enc')).size / 1024).toFixed(0) + 'KB / 時点', builtAt);
