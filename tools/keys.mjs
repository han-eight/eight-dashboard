// 最初に1回だけ：鍵の組を作る。docs/pub.json（かける鍵・公開してよい）と docs/key.enc（開ける鍵を合言葉で包んだもの）ができる。
// 合言葉を変えるとき：このMacで `node tools/keys.mjs --rewrap`（古い合言葉を DASH_OLD_PASS に、新しい合言葉をキーチェーンに入れてから）。
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
const R = (...p) => path.join(decodeURIComponent(path.dirname(path.dirname(new URL(import.meta.url).pathname))), ...p);
const keychain = () => { try { return execFileSync('security', ['find-generic-password', '-a', 'eight-dashboard', '-s', 'eight-dashboard-pass', '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\n$/, ''); } catch (e) { return ''; } };
const pass = process.env.DASH_PASS || keychain();
if ([...pass].length < 12) { console.error('合言葉が無いか、12文字より短いです。'); process.exit(1); }
const IT = 600000;
const wrap = (pkcs8, p) => { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), it = Buffer.alloc(4); it.writeUInt32BE(IT);
  const k = crypto.pbkdf2Sync(Buffer.from(p.normalize('NFKC')), salt, IT, 32, 'sha256'), c = crypto.createCipheriv('aes-256-gcm', k, iv);
  return Buffer.concat([Buffer.from('EDK1'), salt, it, iv, c.update(pkcs8), c.final(), c.getAuthTag()]); };
const unwrap = (f, p) => { const k = crypto.pbkdf2Sync(Buffer.from(p.normalize('NFKC')), f.subarray(4, 20), f.readUInt32BE(20), 32, 'sha256'), d = crypto.createDecipheriv('aes-256-gcm', k, f.subarray(24, 36)); d.setAuthTag(f.subarray(f.length - 16)); return Buffer.concat([d.update(f.subarray(36, f.length - 16)), d.final()]); };
fs.mkdirSync(R('docs'), { recursive: true });
if (process.argv[2] === '--rewrap') {
  const pkcs8 = unwrap(fs.readFileSync(R('docs', 'key.enc')), process.env.DASH_OLD_PASS || '');
  fs.writeFileSync(R('docs', 'key.enc'), wrap(pkcs8, pass)); console.log('開ける鍵を、新しい合言葉で包み直しました。');
} else {
  if (fs.existsSync(R('docs', 'key.enc')) && process.argv[2] !== '--new') { console.error('すでに鍵があります。作り直すなら --new（今のデータは全部読めなくなります）。'); process.exit(1); }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  fs.writeFileSync(R('docs', 'pub.json'), JSON.stringify(publicKey.export({ format: 'jwk' })));
  fs.writeFileSync(R('docs', 'key.enc'), wrap(privateKey.export({ format: 'der', type: 'pkcs8' }), pass));
  console.log('鍵の組を作りました。');
}
