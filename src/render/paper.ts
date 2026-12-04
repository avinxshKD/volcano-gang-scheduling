import { EDGE_ROUGHNESS, GRAIN_AMOUNT, INK_BREAKUP, PAPER } from '../look';

// Prints the flat artwork layer onto paper: static fibres and tooth, ink whose edges wander and
// whose coverage breaks up a little, and grain that is re-rolled with the seed.
const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;

uniform sampler2D artwork;
uniform vec2 size;
uniform float seed;
uniform vec3 paper;
uniform float grain;
uniform float roughness;
uniform float breakup;
out vec4 color;

uint hash(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v.x ^ v.y ^ v.z;
}

float random(vec2 cell, float layer) {
  return float(hash(uvec3(uvec2(cell + 4096.0), uint(layer)))) / 4294967295.0;
}

float noise(vec2 p, float layer) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(random(cell, layer), random(cell + vec2(1.0, 0.0), layer), u.x),
    mix(random(cell + vec2(0.0, 1.0), layer), random(cell + vec2(1.0, 1.0), layer), u.x),
    u.y);
}

void main() {
  vec2 pixel = gl_FragCoord.xy;
  float frame = seed * 8.0 + 16.0;

  float fibres = (noise(pixel / 220.0, 1.0) - 0.5) * 0.05
               + (noise(pixel / 26.0, 2.0) - 0.5) * 0.025
               + (noise(pixel * vec2(0.025, 0.35), 3.0) - 0.5) * 0.02;
  vec2 centred = (pixel / size - 0.5) * vec2(size.x / size.y, 1.0);
  float vignette = 1.0 - 0.07 * smoothstep(0.45, 1.05, length(centred));
  vec3 sheet = paper * (1.0 + fibres) * vignette;

  vec2 wander = vec2(noise(pixel / 5.0, frame), noise(pixel / 5.0, frame + 1.0)) - 0.5;
  vec4 art = texture(artwork, (pixel + wander * 2.0 * roughness) / size);

  float tooth = mix(1.0 - breakup, 1.0, noise(pixel / 3.0, 4.0));
  float specks = smoothstep(0.08, 0.2, noise(pixel / 1.7, frame + 2.0));
  float strength = tooth * mix(0.75, 1.0, specks);

  // The artwork is premultiplied. Ink takes on the paper's texture, so a paper-coloured fill
  // shows the same fibres as bare paper.
  vec3 printed = sheet * (1.0 - art.a * strength) + art.rgb * strength * sheet / paper;
  printed += (random(pixel, frame + 3.0) - 0.5) * grain;
  color = vec4(printed, 1.0);
}`;

function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`The paper shader did not compile: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

export class Paper {
  private readonly gl: WebGL2RenderingContext;
  private readonly seedLocation: WebGLUniformLocation | null;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false });
    if (!gl) throw new Error('This browser has no WebGL 2, which the paper pass needs.');
    this.gl = gl;

    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`The paper shader did not link: ${gl.getProgramInfoLog(program)}`);
    }
    gl.useProgram(program);
    gl.uniform2f(gl.getUniformLocation(program, 'size'), canvas.width, canvas.height);
    gl.uniform3f(gl.getUniformLocation(program, 'paper'), ...hexToRgb(PAPER));
    gl.uniform1f(gl.getUniformLocation(program, 'grain'), GRAIN_AMOUNT);
    gl.uniform1f(gl.getUniformLocation(program, 'roughness'), EDGE_ROUGHNESS);
    gl.uniform1f(gl.getUniformLocation(program, 'breakup'), INK_BREAKUP);
    gl.uniform1i(gl.getUniformLocation(program, 'artwork'), 0);
    this.seedLocation = gl.getUniformLocation(program, 'seed');

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // Puts the artwork's top row at the top of the frame in GL's bottom-up coordinates.
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    // Straight alpha would bleed the black of transparent pixels into light edges when filtered.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  draw(artwork: HTMLCanvasElement, seed: number): void {
    const gl = this.gl;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, artwork);
    gl.uniform1f(this.seedLocation, seed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Reads the frame just drawn, bottom row first. Must run in the same task as draw. */
  read(into: Uint8Array): void {
    this.gl.readPixels(0, 0, this.canvas.width, this.canvas.height, this.gl.RGBA, this.gl.UNSIGNED_BYTE, into);
  }
}
