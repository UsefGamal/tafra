// Draws the 3D body with WebGL2: one draw call, turned about its upright axis.
// No library: three.js would add 136 KB for this one picture.
// Shared under CC BY-SA 4.0, see public/body3d/LICENSE.txt.
import { nearestPart, PART_GROUP } from '../lib/body3d.js';

const VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec3 place;
layout(location=1) in float part;
layout(location=2) in float edge;
layout(location=3) in vec3 normal;
layout(location=4) in float shade;
uniform float angle;
uniform vec2 scale;
uniform vec4 colours[${PART_GROUP.length}];
out vec3 vNormal;
out float vEdge;
out float vShade;
flat out vec4 vColour;
flat out float vPart;
void main() {
  float c = cos(angle), s = sin(angle);
  mat3 turn = mat3(c, -s, 0., s, c, 0., 0., 0., 1.);
  vec3 p = turn * place;
  vNormal = turn * normal;
  vEdge = edge;
  vShade = shade;
  vColour = colours[int(part + .5)];
  vPart = part;
  gl_Position = vec4(p.x * scale.x, p.z * scale.y, p.y * .5, 1.);
}`;

// Two soft lights, the creases darker, a thin line where two muscles meet,
// and a bright (dark, in the light theme) line around the picked group.
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vNormal;
in float vEdge;
in float vShade;
flat in vec4 vColour;
flat in float vPart;
uniform bool picking;
uniform float light;
out vec4 pixel;
void main() {
  if (picking) { pixel = vec4(vPart / 255., 0., 0., 1.); return; }
  vec3 n = normalize(vNormal);
  float key = max(dot(n, normalize(vec3(-.55, -.45, .7))), 0.);
  float side = max(dot(n, normalize(vec3(.85, -.35, .15))), 0.);
  float lit = (mix(.52, .84, light) + mix(.52, .34, light) * key + .16 * side) * mix(1., vShade, mix(.80, .55, light));
  bool on = vColour.a > .5;
  float from = on ? .2 : .05;
  float line = 1. - smoothstep(from, from + max(fwidth(vEdge) * 1.4, .12), vEdge);
  vec3 lineColour = on ? mix(vec3(1.), vec3(.07), light) : mix(vec3(.03), vColour.rgb * .35, light);
  vec3 c = mix(vColour.rgb * lit, lineColour, line * (on ? .9 : mix(.5, .6, light)));
  float shine = pow(max(dot(n, normalize(vec3(-.3, -.9, .45))), 0.), 24.) * .07;
  pixel = vec4(c + shine * (1. - line), 1.);
}`;

/** A viewer on `canvas`, or null when this phone can't draw it.
 * draw(angle, colours, light) paints one frame; pick(angle, x, y, reach)
 * gives the muscle number at a canvas pixel. */
export function bodyViewer(canvas, model) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, model.vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.indices, gl.STATIC_DRAW);
  // [numbers, type, scaled to 0..1 (or -1..1), byte], see LICENSE.txt.
  [[3, gl.SHORT, true, 0], [1, gl.UNSIGNED_BYTE, false, 6], [1, gl.UNSIGNED_BYTE, true, 7], [3, gl.BYTE, true, 8], [1, gl.UNSIGNED_BYTE, true, 11]].forEach(([n, type, scaled, at], i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, type, scaled, 12, at);
  });
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  const at = Object.fromEntries(['angle', 'scale', 'colours', 'picking', 'light'].map((n) => [n, gl.getUniformLocation(program, n)]));

  const paint = (angle, picking) => {
    const { width, height } = canvas;
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // The whole figure fits, arms included, in a narrow box too.
    const k = Math.min(0.97, (0.97 * width) / height / 0.47);
    gl.uniform2f(at.scale, (k * height) / width, k);
    gl.uniform1f(at.angle, angle);
    gl.uniform1i(at.picking, picking ? 1 : 0);
    gl.drawElements(gl.TRIANGLES, model.indices.length, gl.UNSIGNED_SHORT, 0);
  };

  return {
    draw(angle, colours, light) {
      gl.uniform4fv(at.colours, colours);
      gl.uniform1f(at.light, light ? 1 : 0);
      paint(angle, false);
    },
    // Off screen and without smoothed edges, where two numbers would blend
    // into a third muscle's.
    pick(angle, x, y, reach) {
      const frame = gl.createFramebuffer();
      const colour = gl.createRenderbuffer();
      const depth = gl.createRenderbuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.bindRenderbuffer(gl.RENDERBUFFER, colour);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, canvas.width, canvas.height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colour);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, canvas.width, canvas.height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      paint(angle, true);
      const side = 2 * reach + 1;
      const pixels = new Uint8Array(side * side * 4);
      gl.readPixels(Math.round(x) - reach, canvas.height - 1 - Math.round(y) - reach, side, side, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(frame);
      gl.deleteRenderbuffer(colour);
      gl.deleteRenderbuffer(depth);
      return nearestPart(pixels, side);
    },
    /** Hands the graphics memory back at once, not at the next clean-up. */
    close() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
