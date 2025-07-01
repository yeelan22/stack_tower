uniform vec3 colorA;     // cyan (#43A5C4)
uniform vec3 colorB;     // magenta (#AE4585)
uniform float time;

varying vec3 vBarycentric;

float edgeFactor() {
    vec3 d = fwidth(vBarycentric);
    vec3 a3 = smoothstep(vec3(0.0), d * 1.5, vBarycentric);
    return min(min(a3.x, a3.y), a3.z);
}

void main() {
    float edge = 1.0 - edgeFactor();

    // Gradient based on screen-space Y + time = animated vertical sweep
    float gradient = fract((gl_FragCoord.y + time * 100.0) / 500.0); // animated 0→1 loop
    vec3 neon = mix(colorA, colorB, gradient);

    vec3 base = vec3(0.034); // Dark block surface
    vec3 glow = neon * pow(edge, 2.5);

    gl_FragColor = vec4(base + glow, 1.0);
}