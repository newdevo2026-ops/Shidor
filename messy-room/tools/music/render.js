// Renders a tune written in tools/music/<name>.js to assets/sound/<name>.mp3 (and a preview mp3 that plays the loop twice).
// Usage, from messy-room/:  node tools/music/render.js home [preview-folder]
// Needs Playwright with Chromium, and ffmpeg. Prints the loop length the game needs.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const name = process.argv[2] || 'home', prevDir = process.argv[3], SR = 44100;
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.addScriptTag({ path: path.join(__dirname, name + '.js') });
  const r = await p.evaluate(async sr => {
    const { L, left, right } = await render(sr); let pk = 0;
    for (const ch of [left, right]) for (let i = 0; i < ch.length; i++) pk = Math.max(pk, Math.abs(ch[i]));
    const g = .89 / pk, n = left.length, pcm = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) { pcm[2 * i] = Math.round(left[i] * g * 32767); pcm[2 * i + 1] = Math.round(right[i] * g * 32767) }
    const u8 = new Uint8Array(pcm.buffer), parts = [];
    for (let i = 0; i < u8.length; i += 0x8000) parts.push(btoa(String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000))));
    return { L, parts, peak: pk };
  }, SR);
  await b.close();
  const data = Buffer.concat(r.parts.map(s => Buffer.from(s, 'base64'))), h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  const tmp = path.join(require('os').tmpdir(), `music-${name}.wav`); fs.writeFileSync(tmp, Buffer.concat([h, data]));
  // mp3: every browser decodes it, and the artifact viewer serves it (it refuses .m4a)
  const out = path.join('assets', 'sound', name + '.mp3');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'libmp3lame', '-b:a', '128k', out]);
  if (prevDir) { // the loop played twice, with a fade at the very end, to hear the join
    const n = Math.round(r.L * SR);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-af', `atrim=start_sample=${SR}:end_sample=${SR + n},asetpts=N/SR/TB,aloop=loop=1:size=${n},afade=t=in:d=1.5,afade=t=out:st=${(2 * r.L - 4).toFixed(2)}:d=4`, '-c:a', 'libmp3lame', '-b:a', '160k', path.join(prevDir, name + '-preview.mp3')]);
  }
  fs.unlinkSync(tmp);
  console.log(JSON.stringify({ name, loopStart: 1, loopEnd: +(1 + r.L).toFixed(6), seconds: +(r.L + 2).toFixed(2), kb: Math.round(fs.statSync(out).size / 1024), peak: +r.peak.toFixed(3) }));
})();
