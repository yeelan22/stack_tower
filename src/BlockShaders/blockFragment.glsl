// blockFragment.glsl

uniform vec3 colorA;     // cyan (#43A5C4)
uniform vec3 colorB;     // magenta (#AE4585)
uniform float time;

varying vec3 vBarycentric;

float edgeFactor() {
    vec3 d = fwidth(vBarycentric);
    vec3 a3 = smoothstep(vec3(0.01), vec3(0.02) + d, vBarycentric);
    return min(min(a3.x, a3.y), a3.z);
}

void main() {
    float edge = 1.0 - edgeFactor();
    float pulse = 0.5 + 0.5 * sin(time * 5.0);

    // Blended animated neon color
    vec3 neon = mix(colorA, colorB, pulse);

    vec3 glow = neon * pow(edge, 2.5); // make the edge crisp

    // Black interior, neon glow edges
    gl_FragColor = vec4(glow, 1.0);
}