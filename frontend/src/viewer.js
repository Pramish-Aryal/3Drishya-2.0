import * as Three from 'three';

import { OrbitControls } from "three/examples/jsm/controls/OrbitControls"

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import * as GaussianSplats3D from '@mkkellogg/gaussian-splats-3d';

import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { assetUrl, isPhone, siteUrl, withAssetUrls } from './assets.js';
import { applyCameraView, frameSplats } from './framing.js';



const loader = new GLTFLoader();

let canvas = document.querySelector('#viewer-canvas');
// No MSAA: splats are soft already, and multisampling multiplies their pixel cost
let renderer = new Three.WebGLRenderer({ canvas: canvas, antialias: false });

const scene = new Three.Scene();
const camera = new Three.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);

const light = new Three.AmbientLight(0xffffff); // soft white light
scene.add(light);

const spotLight = new Three.SpotLight(0xffffff, 7);
spotLight.position.set(0, 1500, 200);
spotLight.angle = Math.PI * 0.2;
spotLight.decay = 0;
spotLight.castShadow = true;
spotLight.shadow.camera.near = 200;
spotLight.shadow.camera.far = 2000;
spotLight.shadow.bias = -0.000222;
spotLight.shadow.mapSize.width = 1024;
spotLight.shadow.mapSize.height = 1024;
scene.add(spotLight);

camera.position.set(0, 0, 100);
camera.lookAt(0, 0, 0);

const clock = new Three.Clock();

let sceneName = null
let addedSplats = [] // path array of splats
let addedObjs = [] // path array of objects

//object-info
let objectInfo = document.getElementById("object-info")
let userDataContent = document.getElementById("userDataContent");
let userDataTitle = document.getElementById("userDataTitle");
let closeButton = document.getElementById("close-button");

//text-renderer
const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(window.innerWidth, window.innerHeight);
labelRenderer.domElement.style.position = 'absolute';
labelRenderer.domElement.style.top = '0';
labelRenderer.domElement.style.pointerEvents = 'none'
document.body.appendChild(labelRenderer.domElement);

const labelDiv = document.createElement('div');
labelDiv.className = 'label';
const labelObject = new CSS2DObject(labelDiv);
labelObject.visible = false
const mouse = new Three.Vector2();
let raycaster = new Three.Raycaster();

canvas.addEventListener('mousemove', onDocumentMouseMove, false);
canvas.addEventListener('click', onDocumentMouseClick, false)

// Curated scenes never move, so let the library optimize for a static scene; only a visitor's
// own file needs dynamic mode (the Flip button rotates it).
// gpuAcceleratedSort off: its per-frame GPU distance pass is the bottleneck on integrated and
// mobile GPUs (measured: Civil Bench 5 -> 25 fps, Pimbahal Exhibition 24 -> 46 fps).
let viewer = new GaussianSplats3D.DropInViewer({
    'sharedMemoryForWorkers': false,
    'gpuAcceleratedSort': false,
    'dynamicScene': !new URLSearchParams(location.search).get('scene'),
});

scene.add(viewer)
window.scene = scene
const popLength = scene.children.length;


const mouse_controls = new OrbitControls(camera, renderer.domElement);
mouse_controls.enableDamping = true;
mouse_controls.enablePan = true;
mouse_controls.enableZoom = true;
// Smoother, less twitchy feel; scroll heads toward whatever is under the cursor
mouse_controls.dampingFactor = 0.08;
mouse_controls.rotateSpeed = 0.5;
mouse_controls.zoomSpeed = 0.8;
mouse_controls.zoomToCursor = true;

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    labelRenderer.setSize(window.innerWidth, window.innerHeight);
});

// Handles for tuning scenes from the browser console during development
if (import.meta.env.DEV) Object.assign(window, { camera, controls: mouse_controls, splatViewer: viewer, renderer });

function get_url_param(key) {
    const queryString = window.location.search;
    const urlParams = new URLSearchParams(queryString);
    return urlParams.get(key)
}

function gotoeditor(sceneName) {
    window.location.href = `editor.html?scene=${encodeURIComponent(sceneName)}`;
}

const gotoEditorButton = document.getElementById('gotoEditorButton');
// The editor only exists under `npm run dev`
if (gotoEditorButton && import.meta.env.DEV) {
    gotoEditorButton.hidden = false;
    gotoEditorButton.addEventListener('click', function () {
        gotoeditor(sceneName);
    });
}

function onDocumentMouseMove(event) {
    // event.preventDefault();
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
}

function onDocumentMouseClick(event) {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    // update the picking ray with the camera and mouse position
    raycaster.setFromCamera(mouse, camera);

    // calculate objects intersecting the picking ray
    let intersects = raycaster.intersectObjects(scene.children, true); // Use true to check descendants
    for (let i = 0; i < intersects.length; i++) {
        let object = intersects[i].object;
        // Check if the intersected object or its parent has the 'draggable' property
        while (object && !object.userData['draggable']) {
            object = object.parent;
        }
        if (object && object.userData['draggable']) {
            if (object.userData['infoDisplay']) {
                objectInfo.style.display = "flex";
                displayObjectInfo(object);
            }
            break; // Only attach the first draggable object
        }
    }
}

let renderObjectModel = false
let objectInfoControls
let objectScene, objectCamera, objectRenderer

function objectSceneInit() {
    objectScene = new Three.Scene();
    objectScene.background = new Three.Color("#70A9A1");
    const modelSize = document.getElementById('object-model').getBoundingClientRect();
    objectCamera = new Three.PerspectiveCamera(75, modelSize.width / modelSize.height, 0.1, 1000);

    // Set up renderer
    const objectInfo = document.getElementById('object-model');
    objectRenderer = new Three.WebGLRenderer({ canvas: objectInfo });
    objectRenderer.setSize(modelSize.width, modelSize.height);

    // Set up OrbitControls
    objectInfoControls = new OrbitControls(objectCamera, objectRenderer.domElement);
}

function objectScenePrep(object) {

    console.log("Initing the sub scene here")
    // Set up ambient light
    objectSceneInit();
    let ambientLight = new Three.AmbientLight(0xffffff, 5.0);
    objectScene.add(ambientLight);

    objectInfoControls.enabled = true;
    // Clone objects
    const clonedObject = object.clone();
    objectScene.add(clonedObject);
    console.log(clonedObject, object);
    // Calculate the bounding box of the cloned objects
    const boundingBox = new Three.Box3().setFromObject(clonedObject);
    // Calculate the center of the bounding box
    const center = new Three.Vector3();
    boundingBox.getCenter(center);
    // Set camera position to look at the center of the bounding box
    objectCamera.position.set(center.x, center.y, boundingBox.max.z + 2);
    // Set the target of the OrbitControls to the center of the bounding box
    objectInfoControls.target.set(center.x, center.y, center.z);
    // Update the camera and controls
    objectCamera.updateProjectionMatrix();
    objectInfoControls.update();
    objectRenderer.render(objectScene, objectCamera);

    console.log(objectScene);
}

function displayObjectInfo(selectedObject) {
    // Set the content of object-info based on the userData of the selected object
    // You can customize this part based on your object structure
    canvas.style.pointerEvents = "none"
    objectInfo.style.pointerEvents = "auto"
    userDataTitle.replaceChildren(Object.assign(document.createElement("h2"), { textContent: selectedObject.userData["title"] ?? "" }))
    userDataContent.replaceChildren(Object.assign(document.createElement("p"), { textContent: selectedObject.userData["content"] ?? "" }))
    userDataTitle.style.display = "inline-block";
    userDataContent.style.display = "inline-block";

    //enables object selected to be rendered in object info
    objectScenePrep(selectedObject)
    renderObjectModel = true
    // console.log(selectedObject)

}

closeButton.addEventListener("click", () => {
    objectInfo.style.display = "none"
    canvas.style.pointerEvents = "auto"
    renderObjectModel = false
    disposeObjectScene()
    if (objectInfoControls) {
        objectInfoControls.enabled = false; // Disable the controls when closing
    }

});

function disposeObjectScene() {
    while (objectScene.children.length > 0) {
        objectScene.remove(objectScene.children[0]);
    }
}

////////// SPLINES START //////////////

const positions = [];

const ARC_SEGMENTS = 50;
let spline;
let point = new Three.Vector3();

function spline_init() {
    const geometry = new Three.BufferGeometry();
    geometry.setAttribute('position', new Three.BufferAttribute(new Float32Array(ARC_SEGMENTS * 3), 3));
    let curve = new Three.CatmullRomCurve3(positions);
    curve.curveType = 'catmullrom';
    // curve.curveType = 'centripetal';
    // curve.curveType = 'chordal';
    curve.mesh = new Three.Line(geometry.clone(), new Three.LineBasicMaterial({
        color: 0xff0000,
        opacity: 0.35
    }));
    // curve.mesh.castShadow = true;
    spline = curve;
    // scene.add(curve.mesh)
}


function updateSplineOutline() {
    if (positions.length < 2) return;
    console.log("I'm getting called")
    const splineMesh = spline.mesh;
    const position = splineMesh.geometry.attributes.position;
    for (let i = 0; i < ARC_SEGMENTS; i++) {
        const t = i / (ARC_SEGMENTS - 1);
        spline.getPoint(t, point);
        position.setXYZ(i, point.x, point.y, point.z);
    }
    position.needsUpdate = true;
}

function loadSplinePoints(new_positions) {
    positions.length = 0;
    for (let i = 0; i < new_positions.length; i++) {
        positions.push(new_positions[i]);
    }
    updateSplineOutline();
}

////////// SPLINES END ////////////////

// Keyed by physical key (event.code), so Shift/Caps Lock don't change which key counts as held
let keyboard = {};
addEventListener('keyup', (event) => {
    keyboard[event.code] = false;
    // macOS sends no keyup for keys released while Cmd is held (Cmd+D, Cmd+A...); reset all
    if (event.key === 'Meta') keyboard = {};
});
addEventListener('keydown', (event) => {
    // Shortcuts like Ctrl+D or Cmd+A belong to the browser, not to walking
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    keyboard[event.code] = true;
});
// A key released while the tab is unfocused never fires keyup; don't keep walking
addEventListener('blur', () => { keyboard = {}; });

////////// MOVEMENT //////////////
// Drag orbits around a focus point, double-click a surface to focus on it, scroll moves
// toward the cursor, WASD/arrows walk, Q/E go down/up, Shift moves faster.
// Speeds scale with the scene's start view distance, so tiny objects and big courtyards feel alike.
let sceneScale = 5;
function setSceneScale() {
    sceneScale = Math.max(0.1, camera.position.distanceTo(mouse_controls.target));
}

const forward = new Three.Vector3(), right = new Three.Vector3(), step = new Three.Vector3();
function walk(dt) {
    const axis = (plus, minus) => (plus.some(k => keyboard[k]) ? 1 : 0) - (minus.some(k => keyboard[k]) ? 1 : 0);
    const f = axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
    const r = axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']);
    const u = axis(['KeyE'], ['KeyQ']);
    if (!f && !r && !u) return;

    // Walk on the horizontal plane, like a person, rather than flying where the camera points
    camera.getWorldDirection(forward);
    forward.y = 0;
    // Looking straight down/up leaves no horizontal direction; use the screen's "up" instead
    if (forward.lengthSq() < 1e-6) forward.set(0, 1, 0).applyQuaternion(camera.quaternion).setY(0);
    forward.normalize();
    right.crossVectors(forward, camera.up);
    const speed = sceneScale * 0.3 * ((keyboard.ShiftLeft || keyboard.ShiftRight) ? 3 : 1);
    step.set(0, 0, 0).addScaledVector(forward, f).addScaledVector(right, r).addScaledVector(camera.up, u)
        .normalize().multiplyScalar(speed * dt);
    camera.position.add(step);
    mouse_controls.target.add(step);
    // Keep a running double-click glide in step, or it would pull the target back
    if (focusTo) { focusFrom.add(step); focusTo.add(step); }
}

// Scrolling or pinching in stalls at the orbit target; once the camera gets that close, push the
// target ahead so you can keep moving forward. Runs every frame, so it covers wheel and touch alike.
function keepTargetAhead() {
    const toTarget = mouse_controls.target.clone().sub(camera.position);
    if (toTarget.length() < sceneScale * 0.15) mouse_controls.target.add(toTarget.normalize().multiplyScalar(sceneScale * 0.3));
}

// Double-click (or double-tap) a surface: glide the focus point there, so dragging orbits around it
let focusFrom = null, focusTo = null, focusStart = 0;

// Our own picker: the library's raycaster misses everything in static-scene mode (0.2.3 bug).
// Samples up to ~300k splat centers (cached on first use, in world space) and picks the
// nearest one lying within ~0.6 degrees of the click ray.
// ponytail: sampled, so tiny details can be skipped; raise PICK_SAMPLES if focus feels imprecise
const PICK_SAMPLES = 300000;
let pickCenters = null, pickCount = 0;
function nearestSplatOnRay(ray) {
    const mesh = viewer.viewer.splatMesh;
    const total = mesh?.getSplatCount?.() ?? 0;
    if (!total) return null;
    if (!pickCenters || pickCount !== total) {
        const step = Math.max(1, Math.ceil(total / PICK_SAMPLES));
        pickCenters = new Float32Array(Math.ceil(total / step) * 3);
        const c = new Three.Vector3();
        for (let i = 0, j = 0; i < total; i += step, j += 3) {
            mesh.getSplatCenter(i, c, true);
            pickCenters[j] = c.x; pickCenters[j + 1] = c.y; pickCenters[j + 2] = c.z;
        }
        pickCount = total;
    }
    const { origin: o, direction: d } = ray;
    let bestT = Infinity, best = null;
    for (let j = 0; j < pickCenters.length; j += 3) {
        const vx = pickCenters[j] - o.x, vy = pickCenters[j + 1] - o.y, vz = pickCenters[j + 2] - o.z;
        const t = vx * d.x + vy * d.y + vz * d.z;
        if (t <= 0 || t >= bestT) continue;
        const px = vx - t * d.x, py = vy - t * d.y, pz = vz - t * d.z;
        if (px * px + py * py + pz * pz < (t * 0.01) ** 2) { bestT = t; best = j; }
    }
    return best === null ? null : new Three.Vector3(pickCenters[best], pickCenters[best + 1], pickCenters[best + 2]);
}

const picker = new Three.Raycaster();
function focusAt(x, y) {
    const ndc = new Three.Vector2((x / renderer.domElement.clientWidth) * 2 - 1, -(y / renderer.domElement.clientHeight) * 2 + 1);
    picker.setFromCamera(ndc, camera);
    const hit = nearestSplatOnRay(picker.ray);
    if (!hit) return;
    focusFrom = mouse_controls.target.clone();
    focusTo = hit;
    focusStart = performance.now();
}
renderer.domElement.addEventListener('dblclick', event => focusAt(event.offsetX, event.offsetY));

// iOS Safari never fires dblclick on a canvas, so detect a double-tap by hand: two short,
// still taps within 300 ms and 30 px of each other
let tapStart = null, lastTap = null;
renderer.domElement.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') tapStart = { x: event.offsetX, y: event.offsetY, t: event.timeStamp };
});
renderer.domElement.addEventListener('pointerup', event => {
    if (event.pointerType !== 'touch' || !tapStart) return;
    // Event timestamps, not handler run time: a busy phone can run handlers late
    const now = event.timeStamp;
    const still = Math.hypot(event.offsetX - tapStart.x, event.offsetY - tapStart.y) < 10 && now - tapStart.t < 250;
    tapStart = null;
    if (!still) return;
    if (lastTap && now - lastTap.t < 300 && Math.hypot(event.offsetX - lastTap.x, event.offsetY - lastTap.y) < 30) {
        focusAt(event.offsetX, event.offsetY);
        lastTap = null;
    } else {
        lastTap = { x: event.offsetX, y: event.offsetY, t: now };
    }
});

// On-screen walk pad (touch screens): holding a button holds the matching WASD key
for (const button of document.querySelectorAll('#walk-pad button')) {
    const key = button.dataset.key;
    const release = () => { keyboard[key] = false; };
    button.addEventListener('pointerdown', event => {
        event.preventDefault();
        try { button.setPointerCapture(event.pointerId); } catch { /* not a live pointer */ }
        keyboard[key] = true;
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('contextmenu', event => event.preventDefault()); // long-press menu
}
function glideFocus() {
    if (!focusTo) return;
    const t = Math.min(1, (performance.now() - focusStart) / 400);
    mouse_controls.target.lerpVectors(focusFrom, focusTo, t * (2 - t)); // ease-out
    if (t === 1) focusTo = null;
}
////////// MOVEMENT END //////////////

function render_scene() {
    if (!renderObjectModel) {
        // Hover labels only matter when the scene has 3D models; skip the per-frame raycast otherwise
        let intersects = [];
        if (addedObjs.length) {
            raycaster.setFromCamera(mouse, camera);
            intersects = raycaster.intersectObjects(scene.children, true); // Use true to check descendants
        }
        // console.log(intersects)
        if (intersects.length > 0) {
            for (let i = 0; i < intersects.length; i++) {
                let object = intersects[i].object;
                // Check if the intersected object or its parent has the 'draggable' property
                while (object && !object.userData['draggable']) {
                    object = object.parent;
                }
                if (object && object.userData['draggable'] && object.userData['title']) {
                    object.add(labelObject);
                    labelDiv.textContent = object.userData.title
                    labelObject.visible = true
                    break; // Only attach the first draggable object
                } else {
                    labelObject.visible = false
                }
            }
        } else {
            labelObject.visible = false
        }
        renderer.render(scene, camera);
        labelRenderer.render(scene, camera)
    } else {
        objectRenderer.render(objectScene, objectCamera);
    }
}


let tAlongSpline = 0;
let camPos = new Three.Vector3();

function move_camera_along_spline(dt) {
    let curveSpeed = 0.1;

    if (keyboard.KeyW) {
        tAlongSpline += curveSpeed * dt;
    }
    if (keyboard.KeyS) {
        tAlongSpline -= curveSpeed * dt;
    }


    if (tAlongSpline >= 1.0) tAlongSpline = 1.0;
    if (tAlongSpline <= 0) tAlongSpline = 0;


    spline.getPoint(tAlongSpline, camPos);
    camera.position.copy(camPos);
}

// Splats are limited by pixel fill, not splat count, so trade resolution for frame rate:
// drop it when below 30 fps, raise it again above 50. Measured once a second.
// Phones start lower and may go lower: their GPUs fill far fewer pixels per frame
const MIN_PIXEL_RATIO = isPhone ? 0.4 : 0.5;
let frames = 0, lastFpsCheck = performance.now(), pixelRatio = isPhone ? 0.75 : 1;
renderer.setPixelRatio(pixelRatio);
function adaptResolution() {
    frames++;
    const now = performance.now();
    if (now - lastFpsCheck < 1000) return;
    const fps = frames * 1000 / (now - lastFpsCheck);
    frames = 0;
    lastFpsCheck = now;
    const next = fps < 30 ? Math.max(MIN_PIXEL_RATIO, pixelRatio - 0.125) : fps > 50 ? Math.min(1, pixelRatio + 0.125) : pixelRatio;
    if (next !== pixelRatio) renderer.setPixelRatio(pixelRatio = next);
}

function update() {
    requestAnimationFrame(update);
    // Read every frame so a long idle gap doesn't become one huge step; capped for tab switches
    const dt = Math.min(clock.getDelta(), 0.1);
    // Scenes with a saved camera path drive the camera along it with W/S; others walk freely
    if (spline && positions.length > 0)
        move_camera_along_spline(dt);
    else
        walk(dt);
    glideFocus();
    keepTargetAhead();
    mouse_controls.update();
    render_scene();
    adaptResolution();
}


function main() {
    sceneName = get_url_param('scene');
    document.getElementById('scene-title').textContent = sceneName || 'Your own splat';
    if (sceneName) document.title = `${sceneName} · 3Drishya`;
    // The controls card stays until the visitor starts moving, then folds away (still clickable)
    renderer.domElement.addEventListener('pointerdown', () => { document.getElementById('controls-help').open = false; }, { once: true });
    // On phones the card would cover the view; start it folded (one tap opens it)
    if (matchMedia('(max-width: 600px)').matches) document.getElementById('controls-help').open = false;
    if (sceneName) loadScene();
    else document.getElementById('open-splat').hidden = false;
    renderer.setSize(window.innerWidth, window.innerHeight);
    // objectSceneInit();
    update();
}

const splatFormats = {
    ksplat: GaussianSplats3D.SceneFormat.KSplat,
    splat: GaussianSplats3D.SceneFormat.Splat,
    ply: GaussianSplats3D.SceneFormat.Ply,
};

// A visitor's own splat is read straight from disk through a blob URL; nothing is uploaded.
// Blob URLs have no extension, so the format has to be passed explicitly.
const openSplat = document.getElementById('open-splat');
const openSplatError = document.getElementById('open-splat-error');
const flipButton = document.getElementById('flipButton');
const openAnotherButton = document.getElementById('openAnotherButton');
let ownSplatLoaded = false;

function showOpenSplatError(message) {
    openSplat.hidden = false;
    openSplatError.textContent = message;
    openSplatError.hidden = false;
}

function loadOwnSplat(file) {
    // The 0.2.3 viewer can't unload a scene, so one file per page; "Open another file" reloads
    if (ownSplatLoaded || !file) return;
    const format = splatFormats[file.name.split('.').pop().toLowerCase()];
    if (format === undefined) {
        showOpenSplatError(`"${file.name}" isn't a .ksplat, .splat or .ply file.`);
        return;
    }

    ownSplatLoaded = true;
    openSplat.hidden = true;
    document.getElementById('scene-title').textContent = file.name;
    const url = URL.createObjectURL(file);
    // Same default the editor uses for a new splat: most trainers export y-down, so flip on X.
    // The Flip button undoes it for files that were already exported upright.
    // Promise.resolve: the library returns its own promise type, which has no .finally
    Promise.resolve(viewer.addSplatScene(url, {
        format,
        splatAlphaRemovalThreshold: 5,
        rotation: new Three.Quaternion().setFromAxisAngle(new Three.Vector3(1, 0, 0), Math.PI).toArray(),
    })).then(() => {
        frameSplats(viewer, camera, mouse_controls);
        setSceneScale();
        flipButton.hidden = false;
        openAnotherButton.hidden = false;
    }).catch(() => {
        ownSplatLoaded = false;
        showOpenSplatError(`Couldn't read "${file.name}". Is it a trained Gaussian splat?`);
    }).finally(() => URL.revokeObjectURL(url));
}

document.getElementById('splatFileInput').addEventListener('change', event => loadOwnSplat(event.target.files[0]));

// Drop a file anywhere on the page (only before a splat is open)
addEventListener('dragover', event => { if (!sceneName && !ownSplatLoaded) event.preventDefault(); });
addEventListener('drop', event => {
    if (sceneName || ownSplatLoaded) return;
    event.preventDefault();
    loadOwnSplat(event.dataTransfer.files[0]);
});

flipButton.addEventListener('click', () => {
    const splat = viewer.getSplatScene(0);
    splat.quaternion.premultiply(new Three.Quaternion().setFromAxisAngle(new Three.Vector3(1, 0, 0), Math.PI));
    // Apply the new transform now (the viewer would only do it next frame) so framing sees it
    viewer.viewer.splatMesh.updateTransforms();
    frameSplats(viewer, camera, mouse_controls);
    setSceneScale();
});
openAnotherButton.addEventListener('click', () => location.reload());

document.addEventListener('DOMContentLoaded', main());

function loadScene() {
    // this basically has all the scene and object info, we'll split them in the backend for now I suppose
    addedObjs = []
    addedSplats = []

    while (scene.children.length > popLength) {
        scene.remove(scene.children.pop());
    }
    fetch(siteUrl(`/data/scenes/${encodeURIComponent(sceneName)}.conf`)).then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
    })
        .then(data => {
            console.log(data);
            let tempArr = []
            console.log(data.ksplats)
            viewer.addSplatScenes(withAssetUrls(data.ksplats)).then(() => {
                if (data.camera) applyCameraView(data.camera, camera, mouse_controls, true);
                else frameSplats(viewer, camera, mouse_controls);
                setSceneScale();
            });

            var receivedObjs = data.objects //converted to added objs in next bit of code
            addedSplats = data.ksplats

            spline_init();

            if (data.cameraPaths)
                loadSplinePoints(data.cameraPaths)

            // Done? TODO: @nisan need to add the thing for rotating the objects as well, I don't want to think about them
            // Rebuild objects
            data.objects.forEach(obj => {
                loader.load(
                    // resource URL
                    assetUrl(obj.path),
                    // called when the resource is loaded
                    function (gltf) {
                        gltf.scene.userData['draggable'] = true;

                        scene.add(gltf.scene);
                        let tempObj = {
                            'path': obj.path,
                            'name': obj.name,
                            'ref': gltf.scene //remove transform and add active reference when loading scene
                        }
                        gltf.scene.userData = obj.userData;
                        addedObjs.push(tempObj);

                        //Set Transforms from config file.
                        gltf.scene.position.set(obj.transform.position.x, obj.transform.position.y, obj.transform.position.z);
                        let quaternion = new Three.Quaternion().fromArray(obj.transform.rotation);
                        gltf.scene.setRotationFromQuaternion(quaternion);
                        gltf.scene.scale.set(obj.transform.scale.x, obj.transform.scale.y, obj.transform.scale.z);

                        // @nisan has done something here
                    },
                    // called while loading is progressing
                    function (xhr) {
                        console.log((xhr.loaded / xhr.total * 100) + '% loaded');
                    },
                    // called when loading has errors
                    function (error) {
                        console.log('An error happened:', error);
                    }
                );
            });

            console.log(receivedObjs, " vs", addedObjs)
        })
        .catch(error => {
            console.error('There was a problem with the fetch operation:', error);
            // Don't leave a blank screen: say so, and offer to open a file instead
            showOpenSplatError(`The scene "${sceneName}" couldn't be loaded.`);
        });

}