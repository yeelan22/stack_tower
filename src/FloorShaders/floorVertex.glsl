varying vec2 vUv;
uniform float time;

void main() {
    vUv = uv;
    vec3 pos = position;
    pos.z += sin(time + position.x) * 0.2;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
