precision highp float;
varying vec2 vUv;

uniform float time;

// === Constants via #define instead of uniforms ===
#define COLOR      vec3(1.0, 0.0, 1.0) // Magenta
#define YCOLOR     vec3(0.0, 1.0, 1.0) // cyan
#define DENSITY    13.0
#define LINE_WIDTH 0.047
#define GLOW_POWER 1.5
#define GLOW_MULT  1.6

void main() {
    // Adjust UVs to center and scale
    vec2 uv = vUv * 2.0 - 1.0;

    // Grid pattern
    vec2 grid = abs(fract(uv * DENSITY - 0.5) - 0.5);
    vec2 lines = smoothstep(LINE_WIDTH, 0.0, grid);

    // Alternate colors (checkerboard style)
    float xIndex = floor(uv.x * DENSITY);
    float yIndex = floor(uv.y * DENSITY);
    vec3 lineColor = mix(COLOR, YCOLOR, mod(xIndex + yIndex, 2.0));

    // Glow effect
    float glow = pow(lines.x + lines.y, GLOW_POWER);

    // Fresnel-like fade (still keeps it dynamic)
    float fresnel = 1.0 - abs(uv.y);
    glow *= pow(fresnel, 1.5);

    // Scanline animation
    float scanline = sin((uv.y + time * 0.22) * 40.0) * 0.1 + 0.9;

    // Final combination
    vec3 finalColor = lineColor * glow * scanline * GLOW_MULT;
    float alpha = glow * scanline;

    gl_FragColor = vec4(finalColor, alpha);
}
