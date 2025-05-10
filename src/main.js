import * as THREE from 'three';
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

// [Start Game]
//      |
//      v
// [Initialize Scene]
//  - Set background (black)
//  - Add grid floor (neon style)
//  - Setup camera, lighting
//  - Create first block
const gridMaterial = new THREE.ShaderMaterial({
    uniforms: {
        color: { value: new THREE.Color(0x00ffff) },
        time: { value: 0 }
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
scene.add(gridFloor);

const size = 30;
const divisions = 30;

const gridHelper = new THREE.GridHelper( size, divisions );
scene.add( gridHelper );

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
// Animation loop
function animate() {
    gridMaterial.uniforms.time.value = performance.now() / 2000;
    controls.update();
    requestAnimationFrame(animate);
    renderer.render(scene, camera);
}

// Handle window resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
