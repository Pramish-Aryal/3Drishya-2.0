// Convert a trained Gaussian Splatting .ply into the .ksplat format the viewer reads,
// using the same library version as the site, so the output always matches what it can load.
//   node scripts/ply-to-ksplat.mjs input.ply output.ksplat [compressionLevel=1] [minimumAlpha=5]
// compressionLevel 1 = 16-bit (what the hosted splats use), 0 = full float. minimumAlpha 0-255
// drops nearly transparent splats.
import fs from 'node:fs';
import { PlyParser } from '@mkkellogg/gaussian-splats-3d';

const [input, output, level = '1', alpha = '5'] = process.argv.slice(2);
if (!input || !output) {
    console.error('usage: node scripts/ply-to-ksplat.mjs input.ply output.ksplat [compressionLevel] [minimumAlpha]');
    process.exit(1);
}

const file = fs.readFileSync(input);
const ply = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const splatBuffer = new PlyParser(ply).parseToSplatBuffer(Number(level), Number(alpha));

fs.writeFileSync(output, Buffer.concat([
    Buffer.from(splatBuffer.getHeaderBufferData()),
    Buffer.from(splatBuffer.getSplatBufferData()),
]));
console.log(`${output}: ${splatBuffer.getSplatCount()} splats, ${(fs.statSync(output).size / 1e6).toFixed(1)} MB`);
