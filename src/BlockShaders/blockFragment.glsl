#define colorA vec3(0.0, 1.0, 1.0)  // Cyan
#define colorB vec3(1.0, 0.0, 1.0)  // Magenta
uniform float time;

varying vec3 vNormal;
varying vec3 vWorldPosition;

float fresnel(vec3 normal, vec3 viewDir) {
    return pow(1.0 - dot(normal, viewDir), 3.0);
}

void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    float f = fresnel(normalize(vNormal), viewDir);

    vec3 neonGradient = mix(colorA, colorB, 0.5 + 0.7 * sin(time));
    vec3 rim = neonGradient * f * 0.75;

    vec3 baseColor = vec3(0.25); // Dark chrome base
    vec3 color = baseColor + rim;

    gl_FragColor = vec4(color, 1.0);
}