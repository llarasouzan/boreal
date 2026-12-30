// O céu: um fragment shader alimentado por uma textura de energia.
// Cada linha da textura é uma camada; cada coluna, uma posição horizontal no céu.
import { LAYERS } from './theory.js';

const COLS = 64;

const VERTEX = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';

const FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform sampler2D uEnergy;
uniform vec3 uColor[4];

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){ return noise(p) * .55 + noise(p * 2.1 + 7.) * .28 + noise(p * 4.3 + 13.) * .17; }

float stars(vec2 p){
  vec2 cell = floor(p), f = fract(p) - .5;
  float h = hash(cell);
  vec2 offset = (vec2(hash(cell + 3.1), hash(cell + 7.7)) - .5) * .7;
  float twinkle = .65 + .35 * sin(uTime * (1. + h * 2.) + h * 60.);
  return step(.86, h) * smoothstep(.09, .0, length(f - offset)) * twinkle * (h - .8) * 5.;
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  float x = uv.x * aspect;
  float t = uTime;

  vec3 sky = mix(vec3(.085, .20, .32), vec3(.03, .065, .18), smoothstep(.12, .75, uv.y));
  sky += stars(vec2(x, uv.y) * 26.) * vec3(.85, .92, 1.);

  vec3 light = vec3(0.);
  vec3 ground = vec3(0.);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float wobble = .045 * (noise(vec2(uv.y * 3.5, t * .18 + fi * 5.)) - .5);
    vec4 e = texture2D(uEnergy, vec2(uv.x + wobble, (fi + .5) / 4.));
    float energy = e.r, pitch = e.a;

    float fold = noise(vec2(x * .95 + fi * 7.3, t * .07 + fi * 3.));
    float base = .30 + fi * .055 + (fold - .5) * .34 + .025 * sin(x * 3.2 + t * .35 + fi * 2.) + pitch * .12;
    float d = uv.y - base;

    float rays = .35 + .65 * noise(vec2(x * 15. + fold * 16., t * .45 + fi * 11.));
    rays *= .65 + .35 * noise(vec2(x * 55. + fold * 40., t * .9 + fi * 17.));
    float reach = .09 + .13 * pitch + .16 * energy + .08 * fold;
    float curtain = exp(-max(d, 0.) / reach) * smoothstep(-.045, .012, d);
    float strength = curtain * rays * (.30 + 2.3 * energy);

    vec3 top = mix(uColor[i], vec3(.45, .2, .85), .55);
    light += strength * mix(uColor[i], top, smoothstep(0., .38, d));
    ground += uColor[i] * energy;
  }
  vec3 col = sky + (1. - exp(-light * 1.25));

  float ridge = .15 + .17 * fbm(vec2(x * 1.7 + 4., 2.)) + .02 * noise(vec2(x * 14., 9.));
  float far = smoothstep(ridge + .003, ridge - .003, uv.y);
  col = mix(col, vec3(.045, .095, .20) + ground * .035, far);

  float snowLine = .105 + .016 * sin(x * 1.7 + .6) + .009 * sin(x * 3.9 + 2.);
  float snow = smoothstep(snowLine + .003, snowLine - .003, uv.y);
  vec3 snowColor = vec3(.894, .922, .957);
  float glow = smoothstep(0., snowLine, uv.y);
  vec3 lit = snowColor * mix(vec3(1.), vec3(.70, .78, .90), glow) + ground * .16 * glow;
  col = mix(col, lit, snow);

  col += (hash(gl_FragCoord.xy + fract(t)) - .5) / 255. * (1. - snow);
  gl_FragColor = vec4(col, 1.);
}`;

export class Aurora {
  constructor(canvas) {
    this.canvas = canvas;
    this.energy = LAYERS.map(() => new Float32Array(COLS));
    this.pitch = LAYERS.map(() => new Float32Array(COLS).fill(0.4));
    this.pixels = new Uint8Array(COLS * 4 * 4);
    this.time = 40;
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.ready = this.setup();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ready = false; });
    canvas.addEventListener('webglcontextrestored', () => { this.ready = this.setup(); });
  }

  setup() {
    const gl = this.canvas.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) { this.canvas.style.opacity = 0; return false; }
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Shader da aurora:', gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program).map((s) => gl.getShaderInfoLog(s)));
      this.canvas.style.opacity = 0;
      return false;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.uniform3fv(gl.getUniformLocation(program, 'uColor'), LAYERS.flatMap((l) => l.rgb));
    this.uRes = gl.getUniformLocation(program, 'uRes');
    this.uTime = gl.getUniformLocation(program, 'uTime');
    this.gl = gl;
    return true;
  }

  /** Acende o céu. x e pitch vão de 0 a 1. */
  hit(layer, x, pitch, strength = 1) {
    const width = layer === 1 ? 9 : layer === 3 ? 3 : 4.5;
    const center = x * (COLS - 1);
    for (let i = 0; i < COLS; i++) {
      const g = Math.exp(-(((i - center) / width) ** 2)) * strength;
      this.energy[layer][i] = Math.min(1, this.energy[layer][i] + g * 0.8);
      this.pitch[layer][i] += (pitch - this.pitch[layer][i]) * Math.min(1, g);
    }
  }

  frame(dt) {
    if (!this.ready) return;
    const { gl, canvas } = this;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round(canvas.clientWidth * ratio);
    const h = Math.round(canvas.clientHeight * ratio);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

    const half = [0.55, 1.1, 0.45, 0.22];
    for (let l = 0; l < 4; l++) {
      const decay = 0.5 ** (dt / half[l]);
      for (let i = 0; i < COLS; i++) {
        this.energy[l][i] *= decay;
        const o = (l * COLS + i) * 4;
        this.pixels[o] = this.energy[l][i] * 255;
        this.pixels[o + 3] = this.pitch[l][i] * 255;
      }
    }
    if (!this.still.matches) this.time += dt;
    gl.viewport(0, 0, w, h);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, COLS, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.pixels);
    gl.uniform2f(this.uRes, w, h);
    gl.uniform1f(this.uTime, this.time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
