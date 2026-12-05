import { Vector3 } from 'three';

// Saved view from a scene file: { position: [x,y,z], target: [x,y,z] }
export function applyCameraView(view, camera, controls, fitPortrait = false) {
    camera.position.fromArray(view.position);
    controls.target.fromArray(view.target);
    // Saved views are framed on wide screens; a tall phone screen sees far less side to side,
    // so step back from the target. (The editor passes false so it saves views unchanged.)
    // ponytail: (1/aspect)^0.6 is a feel-based compromise between cropping and distance
    if (fitPortrait && camera.aspect < 1) {
        const offset = camera.position.clone().sub(controls.target).multiplyScalar(Math.pow(1 / camera.aspect, 0.6));
        camera.position.copy(controls.target).add(offset);
    }
    controls.update();
}

export function getCameraView(camera, controls) {
    return { position: camera.position.toArray(), target: controls.target.toArray() };
}

// Default view when a scene has no saved camera (in practice: a visitor's own file, since every
// listed scene saves one). Orbit the median splat center from just outside the bulk of the
// splats, slightly above. Medians/percentiles keep stray floaters from dragging the view off.
// Walk-through captures look best from inside; visitors can scroll or walk in from here.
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

    // Middle 80% of the splats sets the size. Tuning knobs, as fractions of that size:
    const size = Math.max(...axes.map(a => pick(a, 0.9) - pick(a, 0.1)));
    const DISTANCE = 1.0, HEIGHT = 0.35;

    controls.target.set(...axes.map(a => pick(a, 0.5)));
    camera.position.copy(controls.target).add(new Vector3(0, size * HEIGHT, size * DISTANCE));
    controls.update();
}
