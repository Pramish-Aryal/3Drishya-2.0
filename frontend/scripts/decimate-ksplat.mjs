// Make a lighter copy of a .ksplat for phones: keep the N most visible splats, drop the rest.
// Ranked by opacity alone: faint splats (mostly floaters and haze) go first. Size is deliberately
// ignored; fine structures (railings, roofs) are made of many small splats and would vanish.
//   node scripts/decimate-ksplat.mjs input.ksplat output.ksplat maxSplats
// Uses the same library version as the viewer, so the output always loads there.
import fs from 'node:fs';
import { SplatBuffer, SplatCompressor } from '@mkkellogg/gaussian-splats-3d';
import { Vector3, Vector4, Quaternion } from 'three';

const [input, output, maxArg] = process.argv.slice(2);
const max = Number(maxArg);
if (!input || !output || !max) {
    console.error('usage: node scripts/decimate-ksplat.mjs input.ksplat output.ksplat maxSplats');
    process.exit(1);
}

const file = fs.readFileSync(input);
const source = new SplatBuffer(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const count = source.getSplatCount();

// Score every splat
const scores = new Float32Array(count);
const scale = new Vector3(), rotation = new Quaternion(), color = new Vector4();
for (let i = 0; i < count; i++) {
    source.getSplatScaleAndRotation(i, scale, rotation);
    source.getSplatColor(i, color);
    scores[i] = color.w;
}

// Keep the top `max` (ties broken by index order)
const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => scores[b] - scores[a]);
const keep = order.slice(0, Math.min(max, count)).filter(i => scores[i] > 0).sort((a, b) => a - b);

const splats = SplatCompressor.createEmptyUncompressedSplatArray();
const center = new Vector3();
for (const i of keep) {
    source.getSplatCenter(i, center);
    source.getSplatScaleAndRotation(i, scale, rotation);
    source.getSplatColor(i, color);
    splats.addSplat(center.x, center.y, center.z, scale.x, scale.y, scale.z,
        rotation.w, rotation.x, rotation.y, rotation.z, color.x, color.y, color.z, color.w);
}

// Same compression level as the input (the hosted files use 1 = 16-bit)
const result = new SplatCompressor(source.compressionLevel, 1).uncompressedSplatArrayToSplatBuffer(splats);
fs.writeFileSync(output, Buffer.concat([
    Buffer.from(result.getHeaderBufferData()),
    Buffer.from(result.getSplatBufferData()),
]));
console.log(`${output}: ${keep.length} of ${count} splats, ${(fs.statSync(output).size / 1e6).toFixed(1)} MB`);
