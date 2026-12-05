import fs from 'node:fs';
import path from 'node:path';

const scenesDir = 'public/data/scenes';
const thumbsDir = 'public/data/splashImages';
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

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
                    } else if (kind === 'thumb' && body.subarray(0, 4).equals(PNG_MAGIC)) {
                        fs.writeFileSync(path.join(thumbsDir, `${name}.png`), body);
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
