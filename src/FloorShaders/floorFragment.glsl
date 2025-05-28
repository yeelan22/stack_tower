precision highp float;
varying vec2 vUv;
uniform vec3 color;
uniform vec3 ycolor;
uniform float time;

void main() {
    // Adjust UVs to center and scale
    vec2 uv = vUv * 2.0 - 1.0;
    
    // Grid parameters
    float density = 50.0;
    float lineWidth = 0.015;
    float glowPower = 4.0;
    
    // Create grid pattern
    vec2 grid = abs(fract(uv * density - 0.5) - 0.5);
    vec2 lines = smoothstep(lineWidth, 0.0, grid);
    
    // Alternate colors using grid coordinates
    float xIndex = floor(uv.x * density);
    float yIndex = floor(uv.y * density);
    vec3 lineColor = mix(color, ycolor, mod(xIndex + yIndex, 2.0));
    
    // Glow effect
    float glow = pow(lines.x + lines.y, glowPower);
    glow *= 1.0 - smoothstep(0.0, 2.0, length(uv)); // Distance fade
    
    // Scanline animation
    float scanline = sin((uv.y + time * 0.5) * 50.0) * 0.1 + 0.9;
    
    // Combine effects
    vec3 finalColor = lineColor * glow * scanline;
    float alpha = glow * scanline;

    gl_FragColor = vec4(finalColor, alpha);
}
