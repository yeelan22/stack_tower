varying vec2 vUv;
varying vec3 vWorldPosition;

void main() {
    vUv = uv;
    vec3 pos = position;
    pos.z += sin(position.x) * 0.2;
    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
