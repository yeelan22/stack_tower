precision highp float;
varying vec2 vUv;
uniform vec3 color;
uniform float time;

void main() {
    float alpha = 0.5 + sin(time * 2.0 + vUv.x * 10.0) * 0.3;
    gl_FragColor = vec4(color, alpha);
}
