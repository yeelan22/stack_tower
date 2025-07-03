import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import gsap from 'gsap';

// === 1. Initialize Game ===

import floorFragment from './FloorShaders/floorFragment.glsl';
import floorVertex from './FloorShaders/floorVertex.glsl';

import blockFragment from './BlockShaders/blockFragment.glsl';
import blockVertex from './BlockShaders/blockVertex.glsl';

import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

//postprocessing
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

//Reflections
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';


// Scene setup
const canvas = document.querySelector('.canvas');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(5, 5, 7);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const enableEffects = window.innerWidth > 800;
const composer = enableEffects ? new EffectComposer(renderer) : null;
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  1.0, // strength
  0.3, // radius
  0.35 // threshold
);
if (composer) {
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloomPass);
}


// Lighting
// Ambient glow
const ambient = new THREE.AmbientLight(0xff00ff, 0.3); // Pinkish ambient
scene.add(ambient);

// Main directional light with colored shadow
const dirLight = new THREE.DirectionalLight(0x00ffff, 1); // Cyan light
dirLight.position.set(5, 10, 5);
dirLight.castShadow = true;
scene.add(dirLight);

// Optional backlight for edge highlighting
const rimLight = new THREE.PointLight(0xffcc00, 0.7, 30);
rimLight.position.set(-5, 5, -5);
scene.add(rimLight);


// === 2. Set up Physics Engine ===
const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -9.82, 0), // Earth gravity
});
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = true;

//===helpers===//
function createBoxWithBarycentric(width, height, depth) {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    const count = geometry.attributes.position.count;

    const barycentrics = [];
    for (let i = 0; i < count / 3; i++) {
        barycentrics.push(1, 0, 0);
        barycentrics.push(0, 1, 0);
        barycentrics.push(0, 0, 1);
    }

    geometry.setAttribute(
        'aBarycentric',
        new THREE.Float32BufferAttribute(barycentrics, 3)
    );

    return geometry;
}

function createNeonBlockMaterial() {
    return new THREE.ShaderMaterial({
        vertexShader: blockVertex,
        fragmentShader: blockFragment,
        uniforms: {
            time: { value: 0 },
            colorA: { value: new THREE.Color("#43A5C4") }, // Cyan (ycolor from floor)
            colorB: { value: new THREE.Color("#AE4585") }, // Magenta (color from floor)
        },
        side: THREE.DoubleSide,
        transparent: false,
        depthWrite: true,
    });
}
// === 3. Initialize Variables ===

let score = 0;
let level = 0;
let gameOver = false;


let currentWidth = 5;
let currentDepth = 5;

let currentBlock = null;
let time = 0;

let tween = null;
const droppedBlocks = [];

let direction = 'x';  // Start moving in x direction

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


//Floor Reflector
const mirrorGeo = new THREE.PlaneGeometry(30, 30); // same as your existing floor
const floorMirror = new Reflector(mirrorGeo, {
    clipBias: 0.003,
    textureWidth: window.innerWidth * window.devicePixelRatio,
    textureHeight: window.innerHeight * window.devicePixelRatio,
    color: 0x111111,
    recursion: 1,
    encoding: THREE.sRGBEncoding
});

floorMirror.rotation.x = -Math.PI / 2;
floorMirror.position.y = -0.71; // just below your grid floor
scene.add(floorMirror);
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
world.addBody(baseBlockBody);
//++ base box (three.js) ++//
const baseBlockMesh = new THREE.Mesh(
    createBoxWithBarycentric(5, 0.7, 5),
    createNeonBlockMaterial()
);

baseBlockMesh.position.set(0, baseHalfExtents.y, 0);
baseBlockMesh.userData.width = 5; // ✅ Add this line
scene.add(baseBlockMesh);

 
baseBlockBody.position.set(0, baseHalfExtents.y, 0);

//_______Walls Setup_______//
function createWallLines({ width, height, depth, count = 300 }) {
    const geometry = new THREE.BufferGeometry();
    const positions = [];

    for (let i = 0; i < count; i++) {
        const allowedSides = [0, 2, 3]; 
        const side = allowedSides[Math.floor(Math.random() * allowedSides.length)]; // pick one of 4 walls
        const isHorizontal = Math.random() < 0.8; // 30% chance to be horizontal

        let x = 0, y = 0, z = 0;

        const verticalLen = 0.25 + Math.random() * 6.0;
        const horizontalLen = 1.4 + Math.random() * 4.0; // 🔼 longer for better glow!

        y = Math.random() * height;

        // Wall position setup
        switch (side) {
            case 0: // back (z-)
                x = (Math.random() - 0.5) * width;
                z = -depth / 2;
                break;
            case 2: // left (x-)
                x = -width / 2;
                z = (Math.random() - 0.5) * depth;
                break;
            case 3: // right (x+)
                x = width / 2;
                z = (Math.random() - 0.5) * depth;
                break;
        }

        if (isHorizontal) {
            // Adjust orientation by wall
            if (side === 0 || side === 1) {
                // front/back walls → horizontal lines run in +X
                positions.push(
                    x - horizontalLen / 2, y, z,
                    x + horizontalLen / 2, y, z
                );
            } else {
                // left/right walls → horizontal lines run in +Z
                positions.push(
                    x, y, z - horizontalLen / 2,
                    x, y, z + horizontalLen / 2
                );
            }
        } else {
            // Vertical line (Y axis)
            positions.push(
                x, y - verticalLen / 2, z,
                x, y + verticalLen / 2, z
            );
        }
    }

    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));

    // 🌟 Neon Material
    const material = new THREE.LineBasicMaterial({
        color: new THREE.Color("#ff00ff"),
        transparent: true,
        opacity: 1.2,         // 🔼 slightly boost to enhance bloom
        toneMapped: false     // crucial for bloom to pop
    });

    const lines = new THREE.LineSegments(geometry, material);
    lines.name = "wall_lines";

    scene.add(lines);
}

createWallLines({
    width: 30,
    height: 30,
    depth: 30,
    count: 140
});
 
//mirrors

//_______Create the grid lines_______//
function createGlowingCeilingRectangles({
    count = 80,
    ceilingY = 30, // fixed Y level
    areaSize = { width: 45, depth: 45 },
    colors = ["#00ffff", "#ff00ff"], // cyan and magenta
}) {
    const minWidth = 2.2;
    const maxWidth = 4.4;
    const minHeight = 1.2;
    const maxHeight = 2.5;

    for (let i = 0; i < count; i++) {
        // Random dimensions
        const rectWidth = THREE.MathUtils.lerp(minWidth, maxWidth, Math.random());
        const rectHeight = THREE.MathUtils.lerp(minHeight, maxHeight, Math.random());
        const frameThickness = 0.06 + Math.random() * 0.04;

        // Random color from the palette
        const color = new THREE.Color(colors[Math.floor(Math.random() * colors.length)]);

        const mat = new THREE.MeshBasicMaterial({
            color: color,
            toneMapped: false,
            transparent: true,
            opacity: 1,
        });

        // Build geometric bars
        const hBarGeom = new THREE.BoxGeometry(rectWidth, frameThickness, 0.03);
        const vBarGeom = new THREE.BoxGeometry(frameThickness, rectHeight, 0.03);

        const top = new THREE.Mesh(hBarGeom, mat.clone());
        top.position.y = rectHeight / 2;

        const bottom = new THREE.Mesh(hBarGeom, mat.clone());
        bottom.position.y = -rectHeight / 2;

        const left = new THREE.Mesh(vBarGeom, mat.clone());
        left.position.x = -rectWidth / 2;

        const right = new THREE.Mesh(vBarGeom, mat.clone());
        right.position.x = rectWidth / 2;

        const group = new THREE.Group();
        group.add(top, bottom, left, right);

        // Random position within ceiling area (on fixed Y plane)
        const posX = (Math.random() - 0.5) * areaSize.width;
        const posZ = (Math.random() - 0.5) * areaSize.depth;

        group.position.set(posX, ceilingY, posZ);
        group.rotation.x = THREE.MathUtils.degToRad(-90); // facing downward

        scene.add(group);
    }
}
createGlowingCeilingRectangles({
    count: 15,
    areaSize: { width: 30, height: 60, depth: 30 },
    baseHeight: 14,
    color: "#00ffff"  // You can change this to #ff00ff for pink neon
});

function createGlowingCeilingLines({
    count = 100,
    ceilingY = 18,
    areaSize = { width: 30, depth: 30 },
    colors = ["#00ffff", "#ff00ff"],
    lengthRange = [1.0, 4.0],
    thickness = 0.05,
    direction = 'x' // 'x' or 'z'
}) {
    for (let i = 0; i < count; i++) {
        const lineLength = THREE.MathUtils.lerp(lengthRange[0], lengthRange[1], Math.random());

        const geometry = new THREE.BoxGeometry(lineLength, thickness, thickness);
        const color = new THREE.Color(colors[Math.floor(Math.random() * colors.length)]);

        const material = new THREE.MeshBasicMaterial({
            color: color,
            toneMapped: false,
            transparent: true,
            opacity: 1
        });

        const line = new THREE.Mesh(geometry, material);

        // Random ceiling position
        const posX = (Math.random() - 0.5) * areaSize.width;
        const posZ = (Math.random() - 0.5) * areaSize.depth;
        line.position.set(posX, ceilingY, posZ);

        // Rotate consistently based on chosen direction
        line.rotation.y = direction === 'z' ? Math.PI / 2 : 0;

        scene.add(line);

        // Optional glowing flicker
        gsap.to(material, {
            opacity: 0.2 + Math.random() * 0.5,
            repeat: -1,
            yoyo: true,
            duration: 1 + Math.random() * 1.5,
            delay: Math.random() * 2,
            ease: "sine.inOut",
        });
    }
}

// Lines all aligned along the X-axis (left to right visually)
createGlowingCeilingLines({
    count: 20,
    ceilingY: 30,
    areaSize: { width: 40, depth: 40 },
    colors: ["#00ffff", "#ff00ff"],
    lengthRange: [1.5, 4],
    thickness: 0.04,
    direction: 'x' // or 'z'
});


//_______Create the moving block_______//

function spawnMovingBlock(width = 5, depth = 5) {
    const height = 0.7;

    // Get last block on stack or base block
    const lastBlock = stackBlocks.length > 0
        ? stackBlocks[stackBlocks.length - 1].mesh
        : baseBlockMesh;

    // Use last block size if provided
    const w = width || lastBlock.userData.width || 5;
    const d = depth || lastBlock.userData.depth || 5;

    const blockMesh = new THREE.Mesh(
        createBoxWithBarycentric(w, height, d),
        createNeonBlockMaterial()
    );

    blockMesh.userData = {
        width: w,
        height: height,
        depth: d,
    };

    // Position Y just above last block
    const y = lastBlock.position.y + height;

    // Movement range start and end (for tween)
    const range = 8;

    if (direction === 'x') {
        // Moving along x axis
        blockMesh.position.set(-range, y, lastBlock.position.z);
        tween = gsap.to(blockMesh.position, {
            x: range,
            duration: 2.5,
            ease: 'sine.inOut',
            repeat: -1,
            yoyo: true
        });
    } else {
        // Moving along z axis
        blockMesh.position.set(lastBlock.position.x, y, -range);
        tween = gsap.to(blockMesh.position, {
            z: range,
            duration: 2.5,
            ease: 'sine.inOut',
            repeat: -1,
            yoyo: true
        });
    }

    scene.add(blockMesh);
    currentBlock = blockMesh;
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
    const prevDepth = prevBlock.mesh.userData?.depth ?? 5;
    const prevX = prevBlock.mesh.position.x;
    const prevZ = prevBlock.mesh.position.z;

    const currX = currentBlock.position.x;
    const currZ = currentBlock.position.z;

    let overlap, delta;
    if (direction === 'x') {
        const prevLeft = prevX - prevWidth / 2;
        const prevRight = prevX + prevWidth / 2;
        const currLeft = currX - width / 2;
        const currRight = currX + width / 2;

        overlap = Math.min(prevRight, currRight) - Math.max(prevLeft, currLeft);
        delta = currX - prevX;

        if (overlap <= 0) {
            console.log("No overlap — game over");
            zoomOutCamera();
            return;
        }

    } else { // direction === 'z'
        const prevBack = prevZ - prevDepth / 2;
        const prevFront = prevZ + prevDepth / 2;
        const currBack = currZ - depth / 2;
        const currFront = currZ + depth / 2;

        overlap = Math.min(prevFront, currFront) - Math.max(prevBack, currBack);
        delta = currZ - prevZ;

        if (overlap <= 0) {
            console.log("No overlap — game over");
            zoomOutCamera();   
            return;
        }
    }

    const overhang = (direction === 'x' ? width : depth) - overlap;

    let newWidth = width;
    let newDepth = depth;

    if (direction === 'x') {
        newWidth = overlap;
    } else {
        newDepth = overlap;
    }

    // Update geometry with new size
    currentBlock.geometry.dispose();
    currentBlock.geometry = createBoxWithBarycentric(newWidth, height, newDepth);
    currentBlock.userData.width = newWidth;
    currentBlock.userData.depth = newDepth;

    // Recenter position based on direction
    if (direction === 'x') {
        currentBlock.position.x = prevX + delta / 2;
        currentBlock.position.z = prevZ;
    } else {
        currentBlock.position.z = prevZ + delta / 2;
        currentBlock.position.x = prevX;
    }

    // Add physics body for the stable part (static)
    const overlapShape = new CANNON.Box(new CANNON.Vec3(newWidth / 2, height / 2, newDepth / 2));
    const overlapBody = new CANNON.Body({
        mass: 0,
        shape: overlapShape,
        position: new CANNON.Vec3(currentBlock.position.x, snappedY, currentBlock.position.z),
    });
    world.addBody(overlapBody);

    stackBlocks.push({ mesh: currentBlock, body: overlapBody });

    // Handle overhang piece
    if (overhang > 0.05) {
        const overhangWidth = direction === 'x' ? overhang : newWidth;
        const overhangDepth = direction === 'z' ? overhang : newDepth;
        const directionSign = delta > 0 ? 1 : -1;

        let overhangX = currentBlock.position.x;
        let overhangZ = currentBlock.position.z;

        if (direction === 'x') {
            overhangX = currentBlock.position.x + directionSign * (newWidth / 2 + overhangWidth / 2);
        } else {
            overhangZ = currentBlock.position.z + directionSign * (newDepth / 2 + overhangDepth / 2);
        }

        const overhangGeom = new THREE.BoxGeometry(overhangWidth, height, overhangDepth);
        const overhangMat = new THREE.MeshStandardMaterial({
            color: 0xff0000,
            transparent: true,
            opacity: 1,
        });
        const overhangMesh = new THREE.Mesh(overhangGeom, overhangMat);
        overhangMesh.position.set(overhangX, snappedY, overhangZ);
        scene.add(overhangMesh);

        const overhangShape = new CANNON.Box(new CANNON.Vec3(overhangWidth / 2, height / 2, overhangDepth / 2));
        const overhangBody = new CANNON.Body({
            mass: 1,
            shape: overhangShape,
            position: new CANNON.Vec3(overhangX, snappedY, overhangZ),
        });
        world.addBody(overhangBody);

        fallingBlocks.push({ mesh: overhangMesh, body: overhangBody });

        // Animate falling and fading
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

    currentBlock = null;
    tween = null;
    level++;

    incrementScore();

    // Update global dimensions
    if (direction === 'x') {
        currentWidth = newWidth;
        // depth remains same
    } else {
        currentDepth = newDepth;
        // width remains same
    }

    // Toggle movement axis
    direction = direction === 'x' ? 'z' : 'x';

    spawnMovingBlock(currentWidth, currentDepth);
}

//Increment Score and move camera
function incrementScore() {
    score++;
    console.log(`Score: ${score}, Level: ${level}`);
}

function zoomOutCamera() {
    const finalY = camera.position.y -4;
    const finalZ = camera.position.z + 11;

    gsap.to(camera.position, {
        y: finalY,
        z: finalZ,
        duration: 2,
        ease: "power2.inOut"
    });

    gsap.to(controls.target, {
        y: controls.target.y + 5,
        duration: 2,
        ease: "power2.inOut"
    });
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

    gridMaterial.uniforms.time.value = performance.now() * 0.00099;
    gridMaterial.uniforms.cameraPosition.value.copy(camera.position);
   //time update for blocks
    const now = performance.now() * 0.001;

    const updateTimeUniform = (mesh) => {
        if (mesh?.material?.uniforms?.time) {
            mesh.material.uniforms.time.value = now;
        }
    };

    updateTimeUniform(baseBlockMesh);
    if (currentBlock) updateTimeUniform(currentBlock);
    stackBlocks.forEach(({ mesh }) => updateTimeUniform(mesh));
    // === SMOOTH CAMERA FOLLOW Y ===
    const targetBlock = stackBlocks.length > 0
        ? stackBlocks[stackBlocks.length - 1].mesh
        : baseBlockMesh;

    const targetY = targetBlock.position.y +3.2; // camera should be a bit above
    camera.position.y += (targetY - camera.position.y -0.2) * 0.025; // smooth lerp
    controls.target.y += (targetY - controls.target.y -0.2) * 0.025;

    if (composer) {
        composer.render();
    } else {
        renderer.render(scene, camera);
    }

}

// Handle window resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
