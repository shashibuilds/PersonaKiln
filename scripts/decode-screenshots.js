import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const assetsDir = path.join(__dirname, 'assets');
const outDir = path.resolve(__dirname, '../public/screenshots');

// Manifest screenshots are stored as base64 text so they can travel through
// text-only tooling; prebuild decodes them into public/screenshots, which
// Vite copies to dist/screenshots for the manifest URLs.
const SCREENSHOTS = [
  { file: 'library-mobile.png', width: 390, height: 844 },
  { file: 'library-desktop.png', width: 1280, height: 800 },
];

fs.mkdirSync(outDir, { recursive: true });
for (const { file, width, height } of SCREENSHOTS) {
  const b64 = fs.readFileSync(path.join(assetsDir, `${file}.b64`), 'utf8');
  const png = Buffer.from(b64.replace(/\s/g, ''), 'base64');
  const signature = png.subarray(0, 8).toString('hex');
  if (signature !== '89504e470d0a1a0a' || png.readUInt32BE(16) !== width || png.readUInt32BE(20) !== height) {
    console.error(`${file}: decoded asset is not a ${width}x${height} PNG`);
    process.exit(1);
  }
  fs.writeFileSync(path.join(outDir, file), png);
  console.log(`✓ screenshots/${file} (${width}x${height})`);
}
