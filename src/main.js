import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import lottie from 'lottie-web';
import gsap from 'gsap';

// === 1. Initialize Game ===

import floorFragment from './FloorShaders/floorFragment.glsl';
import floorVertex from './FloorShaders/floorVertex.glsl';

import blockFragment from './BlockShaders/blockFragment.glsl';
import blockVertex from './BlockShaders/blockVertex.glsl';

//postprocessing
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

//Reflections
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';


import { showMessage, handleGameOver, hideMessage, updateScoreDisplay, setupScoreUI, previousScore } from './UI/UIelements';
setupScoreUI('000');
//messages:
const startMessage = "🟣 WELCOME TO STACK TOWER 🟣\n\nGet ready to build the highest neon tower\n\n in the galaxy!";
const playMessage = " CLICK ANYWHERE or PRESS [ENTER] to drop \n\nyour first block!\n\n ";
// Scene setup
const canvas = document.querySelector('.canvas');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 5, 7.5);
camera.layers.enable(0); // default layer: all normal objects
camera.layers.enable(1); // for reflector to see its layer
camera.layers.enable(2);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);


//=== Post-processing setup ===//
const enableEffects = window.innerWidth > 800;
const composer = enableEffects ? new EffectComposer(renderer) : null;
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  1.0, // strength
  0.2, // radius
  0.35 // threshold
);
if (composer) {
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloomPass);
}

//=== Sounds ===//
let totalAssets = 3; // You have 3 audio files to load
let loadedAssets = 0;

const lottieAnimation = lottie.loadAnimation({
    container: document.getElementById('lottieContainer'),
    renderer: 'svg',
    loop: true,
    autoplay: true,
    path: '/Assets/animatedIcon.json' // Replace with your Lottie file path
});

// Updated progress function with smoother percentage animation
let currentDisplayedProgress = 0;

function updateLoadingProgress() {
    loadedAssets++;
    const targetProgress = Math.round((loadedAssets / totalAssets) * 100);
    
    // Animate the percentage smoothly
    const animateProgress = () => {
        if (currentDisplayedProgress < targetProgress) {
            currentDisplayedProgress++;
            document.getElementById('progressText').textContent = `${currentDisplayedProgress}%`;
            requestAnimationFrame(animateProgress);
        }
    };
    animateProgress();
    
    if (loadedAssets === totalAssets) {
        const loadingScreen = document.getElementById('loadingScreen');
        loadingScreen.style.transition = 'opacity 0.5s ease-out';
        loadingScreen.style.opacity = '0';
        
        // Stop Lottie animation when loading is complete
        lottieAnimation.stop();
        
        setTimeout(() => {
            gameLoaded = true;
            loadingScreen.style.display = 'none';
            
            // Show welcome messages in sequence
            showMessage(startMessage, () => {
                setTimeout(() => showMessage(playMessage), 2000);
            });
        }, 500);
    }
}
// First, create the Audio objects
const listener = new THREE.AudioListener();
camera.add(listener);

let bgMusic;
const sliceSound = new THREE.Audio(listener);  // Add this
const gameOverSound = new THREE.Audio(listener);  // Add this
let audioReady = false;

const audioLoader = new THREE.AudioLoader();

// Then load the audio buffers
audioLoader.load('/Assets/bg.mp3', (buffer) => {
    bgMusic = new THREE.Audio(listener);
    bgMusic.setBuffer(buffer);
    bgMusic.setLoop(true);
    bgMusic.setVolume(0.3);
    audioReady = true;
    updateLoadingProgress();
}, 
(progress) => {
    const percentage = Math.round((progress.loaded / progress.total) * 100);
    document.getElementById('progressText').textContent = `${percentage}%`;
});

audioLoader.load('/Assets/slice.mp3', (buffer) => {
    sliceSound.setBuffer(buffer);
    sliceSound.setVolume(0.4);
    updateLoadingProgress();
});

audioLoader.load('/Assets/fail.mp3', (buffer) => {
    gameOverSound.setBuffer(buffer);
    gameOverSound.setVolume(0.7);
    updateLoadingProgress();
});
// Lighting
// Ambient glow
const ambient = new THREE.AmbientLight(0xff00ff, 0.3); // Pinkish ambient
scene.add(ambient);

// Main directional light with colored shadow
const dirLight = new THREE.DirectionalLight(0x00ffff, 1); // Cyan light
dirLight.position.set(5, 10, 5);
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
            colorA: { value: new THREE.Color("#00ffff") },
            colorB: { value: new THREE.Color("#ff00ff") },
        },
        side: THREE.FrontSide,
        transparent: false,
        depthWrite: true,
    });
}

// === 3. Initialize Variables ===

let score = 0;
let level = 0;
let gameIsOver = false;

function setGameOverFlag(value) {
  gameIsOver = value;
}

let currentWidth = 5;
let currentDepth = 5;

let currentBlock = null;
let gameLoaded = false;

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
    clipBias: 0.01,
    textureWidth: window.innerWidth * window.devicePixelRatio,
    textureHeight: window.innerHeight * window.devicePixelRatio,
    color: 0x000000,
    recursion: 0,
    encoding: THREE.sRGBEncoding
});

floorMirror.layers.set(1); // The mirror mesh itself is in layer 1

// =================== START: ADD THIS CODE ===================
// This is the key to selective reflection.
const originalOnBeforeRender = floorMirror.onBeforeRender;

floorMirror.onBeforeRender = (renderer, scene, camera) => {
    // Temporarily remove the blocks (layer 2) from the camera's view
    // for the reflection rendering pass.
    const originalMask = camera.layers.mask;
    camera.layers.disable(2);

    // Call the original Reflector's render logic
    originalOnBeforeRender.call(floorMirror, renderer, scene, camera);

    // Restore the camera's original layers so it can see the blocks
    // in the main render pass.
    camera.layers.mask = originalMask;
};
// =================== END: ADD THIS CODE ===================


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
baseBlockMesh.layers.set(2);
scene.add(baseBlockMesh);

 
baseBlockBody.position.set(0, baseHalfExtents.y, 0);

//_______Walls Setup_______//
function createInstancedWallLines({ width, height, depth, count = 300 }) {
  const allowedSides = [0, 2, 3];
  const verticalGeom = new THREE.BoxGeometry(0.04, 1.0, 0.04);
  const horizontalGeom = new THREE.BoxGeometry(2.0, 0.04, 0.04);
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#ff00ff"),
    transparent: true,
    opacity: 1.2,
    toneMapped: false
  });

  const verticalMesh = new THREE.InstancedMesh(verticalGeom, material, count);
  const horizontalMesh = new THREE.InstancedMesh(horizontalGeom, material, count);
  let vIndex = 0, hIndex = 0;
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const side = allowedSides[Math.floor(Math.random() * allowedSides.length)];
    const isHorizontal = Math.random() < 0.8;
    const y = Math.random() * height;
    let x = 0, z = 0;

    switch (side) {
      case 0: z = -depth / 2; x = (Math.random() - 0.5) * width; break;
      case 2: x = -width / 2; z = (Math.random() - 0.5) * depth; break;
      case 3: x = width / 2; z = (Math.random() - 0.5) * depth; break;
    }

    dummy.position.set(x, y, z);
    if (!isHorizontal) {
      dummy.updateMatrix();
      verticalMesh.setMatrixAt(vIndex++, dummy.matrix);
    } else {
      if (side === 2 || side === 3) dummy.rotation.y = Math.PI / 2;
      else dummy.rotation.y = 0;
      dummy.updateMatrix();
      horizontalMesh.setMatrixAt(hIndex++, dummy.matrix);
    }
  }

  verticalMesh.count = vIndex;
  horizontalMesh.count = hIndex;
  scene.add(verticalMesh);
  scene.add(horizontalMesh);
}

 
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

function createInstancedCeilingLines({ count = 100, ceilingY = 18, areaSize = { width: 30, depth: 30 }, colors = ["#00ffff", "#ff00ff"], lengthRange = [1.0, 4.0], thickness = 0.05 }) {
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#00ffff"), // one color only to keep instancing simple
    toneMapped: false,
    transparent: true,
    opacity: 1
  });

  const geometry = new THREE.BoxGeometry(1, thickness, thickness);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const length = THREE.MathUtils.lerp(lengthRange[0], lengthRange[1], Math.random());
    dummy.scale.set(length, 1, 1);
    dummy.position.set(
      (Math.random() - 0.5) * areaSize.width,
      ceilingY,
      (Math.random() - 0.5) * areaSize.depth
    );
    dummy.rotation.y = 0;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  scene.add(mesh);
}

createInstancedWallLines({ width: 30, height: 30, depth: 30, count: 140 });
createInstancedCeilingLines({ count: 20, ceilingY: 30, areaSize: { width: 40, depth: 40 } });

//_______Create the moving block_______//

function spawnMovingBlock(width = 5, depth = 5) {
    const height = 0.7;

    if (currentBlock) gsap.killTweensOf(currentBlock.position);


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
    
    blockMesh.layers.set(2); 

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
addEventListener('click', () => {
    if (!gameLoaded) {
        event.preventDefault();
        return;
    }
    dropBlock();
});
addEventListener('keydown', (event) => {
    if (!gameLoaded) {
        event.preventDefault();
        return;
    }
    if (event.key === 'space' || event.key === 'Enter') {
        dropBlock();
    }
}
);

function dropBlock() {
     if (bgMusic && !bgMusic.isPlaying) {
        listener.context.resume().then(() => {
            bgMusic.play();
        });
    }

    if (gameIsOver) return;  

    hideMessage('messageBox');

    if (!currentBlock) return;
    tween?.kill();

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
            handleGameOver(score, level, setGameOverFlag)
            gameOverSound.play();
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
            handleGameOver(score, level);
            gameOverSound.play();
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
    // Replace the overhang piece creation code in dropBlock() with this:
if (overhang > 0.05) {
    sliceSound.play();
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

    // Create overhang mesh with same material as stacking blocks
    const overhangGeom = createBoxWithBarycentric(overhangWidth, height, overhangDepth);
    const overhangMesh = new THREE.Mesh(
        overhangGeom,
        createNeonBlockMaterial()
    );
    
    overhangMesh.layers.set(2); // Same layer as stacking blocks
    overhangMesh.position.set(overhangX, snappedY, overhangZ);
    scene.add(overhangMesh);

    // Physics body for falling piece
    const overhangShape = new CANNON.Box(new CANNON.Vec3(overhangWidth / 2, height / 2, overhangDepth / 2));
    const overhangBody = new CANNON.Body({
        mass: 1,
        shape: overhangShape,
        position: new CANNON.Vec3(overhangX, snappedY, overhangZ),
    });
    
    // Add some initial velocity and rotation for more interesting falls
    const randomVelocity = new CANNON.Vec3(
        (Math.random() - 0.5) * 2,
        0,
        (Math.random() - 0.5) * 2
    );
    overhangBody.velocity.copy(randomVelocity);
    overhangBody.angularVelocity.set(
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2
    );
    
    world.addBody(overhangBody);
    fallingBlocks.push({ mesh: overhangMesh, body: overhangBody });

    // Optional: Remove blocks that fall too far
    setTimeout(() => {
        const index = fallingBlocks.findIndex(block => block.mesh === overhangMesh);
        if (index !== -1) {
            const { mesh, body } = fallingBlocks[index];
            if (mesh.position.y < -20) { // Only remove if it fell really far
                scene.remove(mesh);
                world.removeBody(body);
                mesh.geometry.dispose();
                mesh.material.dispose();
                fallingBlocks.splice(index, 1);
            }
        }
    }, 5000); // Check after 5 seconds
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
  updateScoreDisplay(score);
}

function zoomOutCamera() {
    const finalY = camera.position.y -8;
    const finalZ = camera.position.z + 8.5;

    gsap.to(camera.position, {
        y: finalY,
        z: finalZ,
        duration: 2,
        ease: "power2.inOut"
    });

 
}

 
//____Controlls and animation____//

function animate() {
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

document.querySelector('.again').addEventListener('click', restartGame);
function restartGame() {
  // Hide game over & again button
  const gameOverEl = document.querySelector('.game-over');
  const againBtn = document.querySelector('.again');

  gameOverEl.style.display = 'none';
  againBtn.style.display = 'none';
  againBtn.classList.add('none');

  // Reset state variables
  score = 0;
  level = 0;
  currentWidth = 5;
  currentDepth = 5;
  direction = 'x';
  gameIsOver = false;
  updateScoreDisplay(0); // This will handle previousScore internally

  // Kill any existing tweens
  if (tween) {
    tween.kill();
    tween = null;
  }

  // Remove current block if exists
  if (currentBlock) {
    scene.remove(currentBlock);
    if (currentBlock.geometry) currentBlock.geometry.dispose();
    if (currentBlock.material) currentBlock.material.dispose();
    currentBlock = null;
  }

  // Remove all stacked blocks
  while (stackBlocks.length > 0) {
    const { mesh, body } = stackBlocks.pop();
    if (mesh) {
      scene.remove(mesh);
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) mesh.material.dispose();
    }
    if (body) {
      world.removeBody(body);
    }
  }

  // Remove all falling blocks
  while (fallingBlocks.length > 0) {
    const { mesh, body } = fallingBlocks.pop();
    if (mesh) {
      scene.remove(mesh);
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) mesh.material.dispose();
    }
    if (body) {
      world.removeBody(body);
    }
  }

  // Reset camera
  camera.position.set(0, 5, 7.5);

  // Spawn new moving block
  setTimeout(() => {
    spawnMovingBlock(5, 5);
  }, 100);

  // Show start message again
  showMessage(playMessage);
}