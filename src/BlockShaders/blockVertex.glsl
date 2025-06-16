// blockVertex.glsl
attribute vec3 aBarycentric;
varying vec3 vBarycentric;

void main() {
    vBarycentric = aBarycentric;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}