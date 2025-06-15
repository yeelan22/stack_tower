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

let currentBlock = null;
let time = 0;

let tween = null;
const droppedBlocks = [];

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
baseBlockBody.position.set(0, baseHalfExtents.y, 0);

scene.add(baseBlockMesh);

//_______Create the moving block_______//
function spawnMovingBlock() {
    const blockGroup = new THREE.Group();

    const width = 5, height = 0.7, depth = 5;
    const newBox = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        new THREE.MeshStandardMaterial({ color: 0x00ff00 })
    );
    newBox.position.y = height / 100;
    blockGroup.add(newBox);

    blockGroup.userData = {
        width,
        height,
        depth
    };

blockGroup.position.set(
    -8, 
(baseBlockBody.position.y + (baseHalfExtents.y * 2)) + (level * height) ,
    0
);
    scene.add(blockGroup);

    // Store reference
    currentBlock = blockGroup;

    // Start GSAP movement
    tween = gsap.to(blockGroup.position, {
        x: 8,
        duration: 2.5,
        ease: 'sine.inOut',
        repeat: -1,
        yoyo: true
    });
}

spawnMovingBlock();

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

    // Determine what the current block should align with
    const prevBlock = droppedBlocks[droppedBlocks.length - 1] || {
        mesh: baseBlockMesh,
        body: baseBlockBody
    };

    const prevX = prevBlock.mesh.position.x;
    const currX = currentBlock.position.x;

    const delta = currX - prevX;
    const overlap = width - Math.abs(delta);

    if (overlap <= 0.3) {
        console.log("Game Over!");
        return;
    }

    const newWidth = overlap;
    const overhang = width - overlap;

    // Update geometry to overlap portion
    const newGeometry = new THREE.BoxGeometry(newWidth, height, depth);
    currentBlock.children[0].geometry.dispose();
    currentBlock.children[0].geometry = newGeometry;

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
    droppedBlocks.push({ mesh: currentBlock, body: overlapBody });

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
        droppedBlocks.push({ mesh: overhangMesh, body: overhangBody });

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

    // Clear current block
    currentBlock = null;
    tween = null;
    level++;

    spawnMovingBlock();
}



//____Controlls and animation____//
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
// Animation loop
function animate() {
    controls.update();
    requestAnimationFrame(animate);
     // Step physics
     world.step(1 / 60);

     // Sync dropped blocks
     for (const { mesh, body } of droppedBlocks) {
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
