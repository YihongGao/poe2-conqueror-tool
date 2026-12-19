// Draws the app icon (original artwork, not game art): a gold-ringed shield over a 2x4 formation grid.
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';

const cells = [];
for (let r = 0; r < 2; r++) {
  for (let c = 0; c < 4; c++) {
    const hot = (r === 1 && (c === 1 || c === 2)) || (r === 0 && c === 2);
    cells.push(`<rect x="${150 + c * 56}" y="${196 + r * 56}" width="44" height="44" rx="7" fill="${hot ? '#e8c27a' : '#3a3a40'}" stroke="${hot ? '#fff1c9' : '#55555d'}" stroke-width="2"/>`);
  }
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2a30"/><stop offset="1" stop-color="#121214"/></linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d58f"/><stop offset="1" stop-color="#a8823f"/></linearGradient>
  </defs>
  <rect width="512" height="512" rx="96" fill="url(#bg)"/>
  <path d="M256 56 L420 112 V252 C420 344 352 416 256 458 C160 416 92 344 92 252 V112 Z" fill="#17171a" stroke="url(#gold)" stroke-width="14" stroke-linejoin="round"/>
  <path d="M256 84 L396 130 V250 C396 328 338 392 256 430 C174 392 116 328 116 250 V130 Z" fill="none" stroke="#a8823f" stroke-width="3" opacity="0.6"/>
  ${cells.join('\n  ')}
  <path d="M256 118 L276 150 H236 Z" fill="url(#gold)"/>
</svg>`;
mkdirSync('build', { recursive: true });
writeFileSync('build/icon.svg', svg);
await sharp(Buffer.from(svg)).png().toFile('build/icon.png');
console.log('build/icon.png written');
