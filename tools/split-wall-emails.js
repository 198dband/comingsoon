// Usage: node tools/split-wall-emails.js <wall-export.json> <outdir>
// Input: Firebase console > Realtime Database > wall > Export JSON.
// Output (in <outdir>, keep OUTSIDE the repo, they hold private emails):
//   wall-clean.json   wall with notifyEmail removed  -> import at /wall
//   wallNotify.json   { <songId>: { <key>: {email,t} } } -> import at /wallNotify
const fs = require('fs'), path = require('path');
const [,, inFile, outDir] = process.argv;
if (!inFile || !outDir) { console.error('usage: node split-wall-emails.js <wall-export.json> <outdir>'); process.exit(1); }
const wall = JSON.parse(fs.readFileSync(inFile, 'utf8')) || {};
const notify = {}; let n = 0;
for (const [id, e] of Object.entries(wall)) {
  if (e && Object.prototype.hasOwnProperty.call(e, 'notifyEmail')) {
    const em = String(e.notifyEmail || '').trim();
    if (em) { notify[id] = { ['m' + (++n)]: { email: em.slice(0, 200), t: Date.now() } }; }
    delete e.notifyEmail;
  }
}
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'wall-clean.json'), JSON.stringify(wall, null, 2));
fs.writeFileSync(path.join(outDir, 'wallNotify.json'), JSON.stringify(notify, null, 2));
console.log('songs:', Object.keys(wall).length, ' emails moved:', n);
