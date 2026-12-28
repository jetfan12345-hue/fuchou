// Regenerate assets/audio/manifest.json from the files actually present.
// The game only fetches files listed there, so a missing file never causes a 404.
//   files: legacy OGG pack (desktop / Android)      mp3: their MP3 twins (iOS Safari cannot decode Vorbis)
//   sfx:   Mogul kung fu SFX ids in sfx/<id>.mp3    music: Mogul loops / stingers in music/<id>.mp3
import { readdirSync, writeFileSync, existsSync } from 'node:fs';
const dir = new URL('../assets/audio/', import.meta.url);
const ls = (sub, ext) => { const d = new URL(sub, dir); return existsSync(d) ? readdirSync(d).filter(f => f.endsWith(ext)).sort() : []; };
const files = ls('./', '.ogg'), mp3 = ls('./', '.mp3');
const ids = (sub) => ls(sub, '.mp3').map(f => f.slice(0, -4));
const out = { files, mp3, sfx: ids('sfx/'), music: ids('music/'), musicOgg: ls('music/', '.ogg').map(f => f.slice(0, -4)) };
writeFileSync(new URL('manifest.json', dir), JSON.stringify(out, null, 2) + '\n');
console.log(`manifest.json: ${files.length} ogg, ${mp3.length} mp3, ${out.sfx.length} mogul sfx, ${out.music.length} mogul music`);
