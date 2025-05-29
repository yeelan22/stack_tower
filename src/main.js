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
let level = 1;

let currentBlock = null;
let time = 0;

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
    mass: 0, // Static body
    shape: new CANNON.Box(new CANNON.Vec3(5, 0.7, 5)),
    material: new CANNON.Material('baseBlockMaterial')
});
//++ base box (three.js) ++//
world.addBody(baseBlockBody);
const baseBlockMesh = new THREE.Mesh(
    new THREE.BoxGeometry(5, 0.7, 5),
    new THREE.MeshStandardMaterial({ color: 0x00ff00 })
);
scene.add(baseBlockMesh);

//_______Create the moving block_______//
function spawnMovingBlock() {
    const currentBlock = new THREE.Group();

    const width = 5, height = 0.7, depth = 5;

    const newBox = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        new THREE.MeshStandardMaterial({ color: 0x00ff00 })
    );
    newBox.position.y = height / 2;
    currentBlock.add(newBox);
    currentBlock.userData = {
        width,
        height,
        depth,
        direction: 1
    }
    currentBlock.position.set(-8, 0.01 + height / 2, 0);
    scene.add(currentBlock);

    gsap.to(currentBlock.position, {
        x: 8,
        duration: 2.5,
        ease: 'sine.inOut',
        repeat: -1,
        yoyo: true
      });
}
spawnMovingBlock();
//____Controlls and animation____//
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
// Animation loop
function animate() {
    controls.update();
    requestAnimationFrame(animate);

    baseBlockMesh.position.copy(baseBlockBody.position);
    baseBlockMesh.quaternion.copy(baseBlockBody.quaternion);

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
