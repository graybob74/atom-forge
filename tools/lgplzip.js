#!/usr/bin/env node
/* The source of the LGPL parts as one archive, src/lgpl-source.zip, which build.js puts into the page and
   tools/stage-app.js beside the Windows app's page, so that the source goes wherever the game goes and does not depend
   on any site staying up or public (1.44.1; Help → Other people's work → Download the source). Run it after a change
   in tools/xtb/, gx/, the licence texts or the notices: `node tools/lgplzip.js`. f_139 `lgplzip` fails when the
   archive and the files differ. The archive is the same for the same files: names in order, one fixed date. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
function lgplFiles() { // [name in the archive, file in the repository]
  const ls = execFileSync('git', ['ls-files', '-z', 'tools/xtb', 'gx', 'LICENSES'], { cwd: root }).toString().split('\0').filter(Boolean);
  const list = ls.map(f => [f, f]).concat([['LICENSE.md', 'LICENSE.md'], ['THIRD-PARTY-NOTICES.md', 'THIRD-PARTY-NOTICES.md'], ['.github/workflows/gxtb.yml', '.github/workflows/gxtb.yml'], ['README.md', 'tools/lgpl-source-readme.md']]);
  return list.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}
function zip(entries) { // [name, Buffer] → Buffer (deflate, no dates but one)
  const parts = [], central = []; let at = 0; const time = 0, date = (1 << 5) | 1; // 1980-01-01 00:00
  for (const [name, data] of entries) { const n = Buffer.from(name, 'utf8'), z = zlib.deflateRawSync(data, { level: 9 }), crc = zlib.crc32(data) >>> 0;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(time, 10); h.writeUInt16LE(date, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(time, 12); c.writeUInt16LE(date, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, z); central.push(c, n); at += 30 + n.length + z.length; }
  const cd = Buffer.concat(central), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat(parts.concat([cd, e]));
}
function unzip(buf) { // Buffer → { name: Buffer } (what zip() writes, and nothing more general)
  const out = {}; let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw new Error('not a zip');
  let p = buf.readUInt32LE(e + 16); for (let i = buf.readUInt16LE(e + 10); i > 0; i--) { const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), zs = buf.readUInt32LE(p + 20), at = buf.readUInt32LE(p + 42), name = buf.slice(p + 46, p + 46 + nl).toString('utf8');
    const d = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28); out[name] = buf.readUInt16LE(p + 10) === 8 ? zlib.inflateRawSync(buf.slice(d, d + zs)) : buf.slice(d, d + zs); p += 46 + nl + xl + cl; }
  return out;
}
module.exports = { lgplFiles, zip, unzip };
if (require.main === module) { const list = lgplFiles(), buf = zip(list.map(([n, f]) => [n, fs.readFileSync(path.join(root, f))])), to = path.join(root, 'src', 'lgpl-source.zip');
  fs.writeFileSync(to, buf); const raw = list.reduce((s, [, f]) => s + fs.statSync(path.join(root, f)).size, 0); console.log(`wrote src/lgpl-source.zip: ${list.length} files, ${(raw / 1e6).toFixed(2)} MB of source in ${(buf.length / 1e3).toFixed(0)} kB`); }
