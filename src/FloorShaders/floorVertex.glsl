varying vec2 vUv;

void main() {
    vUv = uv;
    vec3 pos = position;
    pos.z += sin(position.x) * 0.2;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
