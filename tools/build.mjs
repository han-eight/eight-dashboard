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
const defs = {}, answers = {};
for (const f of fs.readdirSync(R('defs'))) { const d = JSON.parse(fs.readFileSync(R('defs', f), 'utf8')); defs[f.replace(/\.json$/, '')] = { tool: d.source.tool, args: d.source.args }; }
for (const f of fs.readdirSync(R('raw'))) { if (!f.endsWith('.json')) continue; const d = JSON.parse(fs.readFileSync(R('raw', f), 'utf8')); answers[d.tool + '|' + stable(d.args)] = d.answer; }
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
