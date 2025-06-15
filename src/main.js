import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import gsap from 'gsap';

// === 1. Initialize Game ===

import floorFragment from './FloorShaders/floorFragment.glsl';
import floorVertex from './FloorShaders/floorVertex.glsl';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
// Scene setup
const canvas = document.querySelector('.canvas');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(5, 5, 5);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

// Lighting
const ambientLight = new THREE.AmbientLight(0x404040, 1); // soft white light
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.6);
dirLight.position.set(5, 10, 7);
scene.add(dirLight);

// === 2. Set up Physics Engine ===
const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -9.82, 0), // Earth gravity
});
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = true;

// === 3. Initialize Variables ===

let score = 0;
let level = 0;

let currentWidth = 5;

let currentBlock = null;
let time = 0;

let tween = null;
const droppedBlocks = [];

const stackBlocks = [];
const fallingBlocks = [];

// === 4. Create World Boundaries ===

//_______Grid Floor Setup_______//


//++ Floor (cannon-es) ++//
const floorBody = new CANNON.Body({
    mass: 0, // Static body
    shape: new CANNON.Plane(),
    material: new CANNON.Material('floorMaterial'),
    position: new CANNON.Vec3(0, -0.5, 0),
});
floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0); // Rotate to horizontal
world.addBody(floorBody);
//++ Floor (three.js) ++//
const gridMaterial = new THREE.ShaderMaterial({
    uniforms: {
        color: { value: new THREE.Color("#AE4585") },
        ycolor: { value: new THREE.Color("#43A5C4") },
        time: { value: 0 },
        cameraPosition: { value: new THREE.Vector3() },
        fogNear: { value: 1},
        fogFar: { value: 5 }
    },
    vertexShader: floorVertex,
    fragmentShader: floorFragment,
    transparent: true,
    side: THREE.DoubleSide,
})
const gridFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    gridMaterial,
);
gridFloor.rotation.x = -Math.PI / 2;
gridFloor.position.y = -0.5;
gridFloor.position.z = 0;
scene.add(gridFloor);

//_______Base Block Setup_______//


//++ base box (cannon-es) ++//
const baseBlockBody = new CANNON.Body({
    mass: 0, 
    material: new CANNON.Material('baseBlockMaterial')
});
const baseHalfExtents = new CANNON.Vec3(2.5, 0.35, 2.5);
const baseShape = new CANNON.Box(baseHalfExtents);
baseBlockBody.addShape(baseShape);
//++ base box (three.js) ++//
world.addBody(baseBlockBody);
const baseBlockMesh = new THREE.Mesh(
    new THREE.BoxGeometry(5, 0.7, 5),
    new THREE.MeshStandardMaterial({ color: 0x00ff00 })
);
baseBlockMesh.position.set(0, baseHalfExtents.y, 0);
baseBlockMesh.userData.width = 5; // ✅ Add this line
scene.add(baseBlockMesh);

 
baseBlockBody.position.set(0, baseHalfExtents.y, 0);

 

//_______Create the moving block_______//
function spawnMovingBlock(width = 5) {
    const height = 0.7, depth = 5;
    const blockMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        new THREE.MeshStandardMaterial({ color: 0x00ff00 })
    );
    
    blockMesh.userData = {
        width,
        height,
        depth
    };

    blockMesh.position.set(
        -8, 
        (baseBlockBody.position.y + (baseHalfExtents.y * 2)) + (level * height),
        0
    );

    scene.add(blockMesh);
    currentBlock = blockMesh;

    tween = gsap.to(blockMesh.position, {
        x: 8,
        duration: 2.5,
        ease: 'sine.inOut',
        repeat: -1,
        yoyo: true
    });
}


spawnMovingBlock(currentWidth);

//_______Create the falling block_______//
addEventListener('click', dropBlock);
addEventListener('keydown', (event) => {
    if (event.key === 'space' || event.key === 'Enter') {
        dropBlock();
    }
}
);

function dropBlock() {
    if (!currentBlock) return;
    tween.kill();

    const { width, height, depth } = currentBlock.userData;
    const baseTop = baseBlockBody.position.y + baseHalfExtents.y * 2;
    const snappedY = baseTop + level * height;
    currentBlock.position.y = snappedY;

    // Use last stable block for alignment, or base block if none
    const prevBlock = stackBlocks.length > 0
        ? stackBlocks[stackBlocks.length - 1]
        : { mesh: baseBlockMesh, body: baseBlockBody };

    const prevWidth = prevBlock.mesh.userData?.width ?? 5;
    const prevX = prevBlock.mesh.position.x;
    const currX = currentBlock.position.x;

    const prevLeft = prevX - prevWidth / 2;
    const prevRight = prevX + prevWidth / 2;
    const currLeft = currX - width / 2;
    const currRight = currX + width / 2;

    const overlap = Math.min(prevRight, currRight) - Math.max(prevLeft, currLeft);
    const delta = currX - prevX;

    if (overlap <= 0) {
        console.log("No overlap — game over");
        return;
    }

    const newWidth = overlap;
    const overhang = width - overlap;

    // Update geometry to overlap portion
    const newGeometry = new THREE.BoxGeometry(newWidth, height, depth);
    currentBlock.geometry.dispose();
    currentBlock.userData.width = newWidth;
    currentBlock.geometry = newGeometry;

    // Recenter mesh X position
    const newX = prevX + delta / 2;
    currentBlock.position.x = newX;

    // Add physics body for the trimmed block (static)
    const overlapShape = new CANNON.Box(new CANNON.Vec3(newWidth / 2, height / 2, depth / 2));
    const overlapBody = new CANNON.Body({
        mass: 0,
        shape: overlapShape,
        position: new CANNON.Vec3(newX, snappedY, currentBlock.position.z),
    });
    world.addBody(overlapBody);

    // Push only stable block to stackBlocks
    stackBlocks.push({ mesh: currentBlock, body: overlapBody });

    // === HANDLE OVERHANG ===
    if (overhang > 0.05) {
        const overhangWidth = overhang;
        const direction = delta > 0 ? 1 : -1;
        const overhangX = currentBlock.position.x + direction * (newWidth / 2 + overhangWidth / 2);

        const overhangGeom = new THREE.BoxGeometry(overhangWidth, height, depth);
        const overhangMat = new THREE.MeshStandardMaterial({
            color: 0xff0000,
            transparent: true,
            opacity: 1
        });
        const overhangMesh = new THREE.Mesh(overhangGeom, overhangMat);
        overhangMesh.position.set(overhangX, snappedY, currentBlock.position.z);
        scene.add(overhangMesh);

        const overhangShape = new CANNON.Box(new CANNON.Vec3(overhangWidth / 2, height / 2, depth / 2));
        const overhangBody = new CANNON.Body({
            mass: 1,
            shape: overhangShape,
            position: new CANNON.Vec3(overhangX, snappedY, currentBlock.position.z)
        });
        world.addBody(overhangBody);

        // Push overhang pieces to fallingBlocks (not stackBlocks)
        fallingBlocks.push({ mesh: overhangMesh, body: overhangBody });

        // === Animate: fall + fade + remove ===
        gsap.to(overhangMesh.position, {
            y: overhangMesh.position.y - 5,
            duration: 1.2,
            ease: "power1.in"
        });
        gsap.to(overhangMat, {
            opacity: 0,
            duration: 1.2,
            ease: "power1.in",
            onComplete: () => {
                scene.remove(overhangMesh);
                world.removeBody(overhangBody);
                overhangMesh.geometry.dispose();
                overhangMat.dispose();
            }
        });
    }

    currentBlock.userData.width = newWidth; // Confirm width update
    currentBlock = null;
    tween = null;
    level++;

    currentWidth = newWidth;
    spawnMovingBlock(currentWidth);
}


//____Controlls and animation____//
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;

function animate() {
    controls.update();
    requestAnimationFrame(animate);
    // Step physics
    world.step(1 / 60);

    // Sync stable blocks
    for (const { mesh, body } of stackBlocks) {
        mesh.position.copy(body.position);
        mesh.quaternion.copy(body.quaternion);
    }
    // Sync falling blocks (overhangs)
    for (const { mesh, body } of fallingBlocks) {
        mesh.position.copy(body.position);
        mesh.quaternion.copy(body.quaternion);
    }

    gridMaterial.uniforms.time.value = performance.now() * 0.0002;
    gridMaterial.uniforms.cameraPosition.value.copy(camera.position);
    renderer.render(scene, camera);
}

// Handle window resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
