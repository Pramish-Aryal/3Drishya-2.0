import { Vector3 } from 'three';

// Saved view from a scene file: { position: [x,y,z], target: [x,y,z] }
export function applyCameraView(view, camera, controls) {
    camera.position.fromArray(view.position);
    controls.target.fromArray(view.target);
    controls.update();
}

export function getCameraView(camera, controls) {
    return { position: camera.position.toArray(), target: controls.target.toArray() };
}

// Default view when a scene has none. Our captures are walk-throughs (courtyards, temples):
// they only look right from inside, near where the photos were taken, and fall apart from
// outside. So: stand inside, near the ground, a little back from the median splat center.
// Medians/percentiles keep stray floaters from dragging the view off the subject.
// ponytail: samples ~20k splats and assumes Y-up, a framing heuristic, not an exact bound
export function frameSplats(dropInViewer, camera, controls) {
    const mesh = dropInViewer.viewer.splatMesh;
    const count = mesh.getSplatCount();
    if (!count) return;

    const step = Math.max(1, Math.floor(count / 20000));
    const axes = [[], [], []];
    const c = new Vector3();
    for (let i = 0; i < count; i += step) {
        mesh.getSplatCenter(i, c, true);
        axes[0].push(c.x);
        axes[1].push(c.y);
        axes[2].push(c.z);
    }
    const pick = (a, t) => a[Math.floor(t * (a.length - 1))];
    axes.forEach(a => a.sort((m, n) => m - n));

    // Middle 80% of the splats sets the size; the low Y percentile approximates the ground
    const size = Math.max(...axes.map(a => pick(a, 0.9) - pick(a, 0.1)));
    const ground = pick(axes[1], 0.1);
    // Tuning knobs, as fractions of the scene size
    const EYE_HEIGHT = 0.16, LOOK_HEIGHT = 0.1, STEP_BACK = 0.35;

    controls.target.set(pick(axes[0], 0.5), ground + size * LOOK_HEIGHT, pick(axes[2], 0.5));
    camera.position.copy(controls.target).add(new Vector3(0, size * (EYE_HEIGHT - LOOK_HEIGHT), size * STEP_BACK));
    controls.update();
}
