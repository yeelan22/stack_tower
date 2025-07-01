precision highp float;
varying vec2 vUv;
uniform vec3 color;
uniform vec3 ycolor;
uniform float time;

void main() {
    // Adjust UVs to center and scale
    vec2 uv = vUv * 2.0 - 1.0;
    
    // Grid parameters
    float density = 13.0;
    float lineWidth = 0.047;
    float glowPower = 1.5;
    
    // Create grid pattern
    vec2 grid = abs(fract(uv * density - 0.5) - 0.5);
    vec2 lines = smoothstep(lineWidth, 0.0, grid);
    
    // Alternate colors using grid coordinates
    float xIndex = floor(uv.x * density);
    float yIndex = floor(uv.y * density);
    vec3 lineColor = mix(color, ycolor, mod(xIndex + yIndex, 2.0));
    
    // Glow effect
    float glow = pow(lines.x + lines.y, glowPower);
    float fresnel = 1.0 - dot(normalize(uv), vec2(0.0));
    glow *= pow(fresnel, 1.5);
 // Distance fade
    
    // Scanline animation
    float scanline = sin((uv.y + time * 0.22) * 40.0) * 0.1 + 0.9;
    
    // Combine effects
    float glowMultiplier = 1.6; // tweak this
    vec3 finalColor = lineColor * glow * scanline * glowMultiplier;

    float alpha = glow * scanline;

    gl_FragColor = vec4(finalColor, alpha);
}
