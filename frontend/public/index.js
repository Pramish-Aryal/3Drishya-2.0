// Homepage: builds the scene grid from data/scenes/index.json. The first listed scene is the
// recommended one; the hero's button and preview point at it.
// Plain script (not bundled), so it stays in public/ and uses relative URLs.

const viewerUrl = name => `src/viewer.html?scene=${encodeURIComponent(name)}`;

// Thumbnails are .webp; older scenes only have a .png
function thumbnail(img, name) {
    const base = `data/splashImages/${encodeURIComponent(name)}`;
    img.src = `${base}.webp`;
    img.onerror = () => {
        img.onerror = () => { img.onerror = null; img.src = 'images/editor/defaultImage.png'; };
        img.src = `${base}.png`;
    };
}

function sceneCard(name, recommended) {
    const li = document.createElement('li');
    li.className = 'scene-card';

    const link = document.createElement('a');
    link.href = viewerUrl(name);

    const thumb = document.createElement('span');
    thumb.className = 'scene-thumb';
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    thumbnail(img, name);
    thumb.appendChild(img);

    const text = document.createElement('span');
    text.className = 'scene-text';
    const title = document.createElement('span');
    title.className = 'scene-name';
    title.textContent = name;
    if (recommended) {
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = 'Recommended';
        title.appendChild(badge);
    }
    text.appendChild(title);

    link.append(thumb, text);
    li.appendChild(link);
    return li;
}

document.addEventListener('DOMContentLoaded', () => {
    // Editing is local only: the "new scene" tile exists only on the dev server
    if (['localhost', '127.0.0.1'].includes(location.hostname)) {
        const card = document.getElementById('newSceneCard');
        card.hidden = false;
        document.getElementById('newSceneForm').addEventListener('submit', event => {
            event.preventDefault();
            const name = document.getElementById('sceneNameInput').value.trim();
            if (name) location.href = `src/editor.html?scene=${encodeURIComponent(name)}&newscene=true`;
        });
    }

    fetch('data/scenes/index.json')
        .then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        })
        .then(({ files }) => {
            const names = files.map(f => f.replace(/\.conf$/, ''));
            const grid = document.getElementById('sceneGrid');
            const ownCard = grid.querySelector('.scene-card-own');
            names.forEach((name, i) => grid.insertBefore(sceneCard(name, i === 0), ownCard));

            const [recommended] = names;
            if (recommended) {
                document.getElementById('heroCta').href = viewerUrl(recommended);
                document.getElementById('heroPreview').href = viewerUrl(recommended);
                document.getElementById('heroPreviewName').textContent = recommended;
                thumbnail(document.getElementById('heroPreviewImg'), recommended);
            }
        })
        // The hero and "open your own" tile still work without the list
        .catch(error => console.error('Could not load the scene list:', error));
});
