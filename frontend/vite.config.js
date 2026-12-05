import fs from 'node:fs';
import path from 'node:path';

const scenesDir = 'public/data/scenes';
const thumbsDir = 'public/data/splashImages';
// Thumbnails are WebP: a RIFF container with WEBP at byte 8
const isWebp = body => body.subarray(0, 4).toString() === 'RIFF' && body.subarray(8, 12).toString() === 'WEBP';

// Dev only (`npm run dev`): lets the editor save scenes and thumbnails straight into
// public/data. It is never part of the build, so the live site stays fully static.
const saveScenes = {
    name: 'save-scenes',
    apply: 'serve',
    configureServer(server) {
        server.middlewares.use('/__save', (req, res) => {
            const url = new URL(req.url, 'http://localhost');
            const name = path.basename(url.searchParams.get('name') || '');
            const kind = url.searchParams.get('kind');
            // Other sites open in the browser can send requests here too; only accept our own page
            const origin = req.headers.origin;
            if (req.method !== 'POST' || !name || (origin && origin !== `http://${req.headers.host}`)) {
                res.statusCode = 403;
                return res.end();
            }

            const chunks = [];
            req.on('data', chunk => chunks.push(chunk));
            req.on('end', () => {
                const body = Buffer.concat(chunks);
                try {
                    if (kind === 'scene') {
                        JSON.parse(body.toString());
                        fs.writeFileSync(path.join(scenesDir, `${name}.conf`), body);
                        const indexPath = path.join(scenesDir, 'index.json');
                        const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
                        if (!index.files.includes(`${name}.conf`)) {
                            index.files.push(`${name}.conf`);
                            fs.writeFileSync(indexPath, JSON.stringify(index));
                        }
                    } else if (kind === 'thumb' && isWebp(body)) {
                        fs.writeFileSync(path.join(thumbsDir, `${name}.webp`), body);
                    } else {
                        throw new Error(`bad ${kind} upload`);
                    }
                    res.end('saved');
                } catch (err) {
                    res.statusCode = 400;
                    res.end(String(err));
                }
            });
        });
    },
};

export default {
    // Set BASE_PATH only if the site is served from a subpath
    base: process.env.BASE_PATH || '/',
    plugins: [saveScenes],
    build: {
        rollupOptions: {
            // The editor is local only (npm run dev); it never ships to the live site
            input: ['index.html', 'about.html', 'src/viewer.html'],
        },
    },
};
