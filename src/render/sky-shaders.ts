import { MOON_GLSL } from './moon-shader';

/** `uProject` turns projection-plane units into clip space. */
const PROJECT = `
uniform mat3 uHorizonToView;
uniform vec2 uProject;
vec3 toView(vec3 horizon) { return uHorizonToView * horizon; }
vec2 toClip(vec3 view) { return 2.0 * view.xy / (1.0 + view.z) * uProject; }`;

const UNPROJECT = `
uniform mat3 uHorizonToView;
uniform vec2 uProject;
in vec2 vClip;
vec3 skyDirection() {
  vec2 p = vClip / uProject;
  float r2 = dot(p, p);
  return vec3(p * 4.0, 4.0 - r2) / (4.0 + r2) * uHorizonToView;
}`;

export const FULLSCREEN_VERTEX = `
out vec2 vClip;
void main() {
  vClip = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
  gl_Position = vec4(vClip, 0.0, 1.0);
}`;

export const SKY_FRAGMENT = `
${UNPROJECT}
out vec4 color;
uniform sampler2D uMilkyWay;
uniform mat3 uHorizonToGalaxy;
uniform float uMilky, uAir, uMoonlight, uSee;
uniform vec3 uZenith, uHorizon, uSunside, uSunAt, uMoonAt;
const float PI = 3.14159265;
float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 d = skyDirection();
  vec3 g = uHorizonToGalaxy * d;
  vec2 uv = vec2(0.5 - atan(g.y, g.x) / (2.0 * PI), 0.5 - asin(clamp(g.z, -1.0, 1.0)) / PI);
  float height = abs(d.z);
  float clear = mix(1.0, smoothstep(-0.02, 0.35, height), uAir);
  vec3 c = textureLod(uMilkyWay, uv, 0.0).rgb * vec3(0.92, 0.97, 1.1) * uMilky * clear;
  if (uAir > 0.0) {
    vec3 light = mix(uHorizon, uZenith, pow(height, 0.42));
    vec2 flatSun = normalize(uSunAt.xy + 1e-5), flatView = d.xy / max(length(d.xy), 1e-4);
    float side = 0.5 + 0.5 * dot(flatSun, flatView);
    light += uSunside * pow(side, 4.0) * exp(-height * 5.0);
    float sunGap = acos(clamp(dot(d, uSunAt), -1.0, 1.0));
    light += vec3(1.0, 0.86, 0.62) * smoothstep(-0.12, 0.05, uSunAt.z) * (0.5 * exp(-sunGap * 9.0) + 0.16 * exp(-sunGap * 2.4));
    float moonGap = acos(clamp(dot(d, uMoonAt), -1.0, 1.0));
    light += vec3(0.5, 0.62, 0.85) * uMoonlight * (0.045 + 0.10 * exp(-moonGap * 2.5) + 0.32 * exp(-moonGap * 12.0));
    c += light * uAir;
  }
  // A little grain stops the dark gradients from banding.
  // With the camera on, the drawn sky steps back and lets the real one through.
  color = vec4(c + (noise(gl_FragCoord.xy) - 0.5) / 180.0, 1.0) * (1.0 - uSee);
}`;

export const STAR_VERTEX = `
${PROJECT}
in vec3 aAt;
in vec2 aLook;
uniform mat3 uToHorizon;
uniform float uLimit, uDpr, uAir, uTime, uTwinkle;
uniform vec2 uDecode;
out vec3 vColor;
out float vGlow;
out float vRays;
vec3 starColor(float bv) {
  vec3 blue = vec3(0.62, 0.74, 1.0), white = vec3(1.0, 0.98, 0.96), gold = vec3(1.0, 0.82, 0.58), red = vec3(1.0, 0.6, 0.36);
  if (bv < 0.4) return mix(blue, white, clamp((bv + 0.3) / 0.7, 0.0, 1.0));
  if (bv < 1.1) return mix(white, gold, (bv - 0.4) / 0.7);
  return mix(gold, red, clamp((bv - 1.1) / 0.7, 0.0, 1.0));
}
void main() {
  float mag = aLook.x * uDecode.x - (uDecode.x < 1.0 ? 2.0 : 0.0);
  float bv = aLook.y * uDecode.y - (uDecode.x < 1.0 ? 0.5 : 0.0);
  vec3 at = uToHorizon * aAt;
  vec3 view = toView(at);
  float air = min(1.0 / (abs(at.z) + 0.06) - 0.94, 12.0) * uAir;
  float m = uLimit - mag - 0.17 * air;
  if (m <= 0.0 || view.z < -0.7) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  gl_Position = vec4(toClip(view), 0.0, 1.0);
  gl_PointSize = uDpr * (3.0 + 0.95 * pow(m, 1.75));
  float seed = fract(sin(dot(aAt, vec3(91.7, 47.3, 12.1))) * 4375.5);
  float shimmer = 1.0 - uTwinkle * (0.12 + 0.035 * air) * (0.5 + 0.5 * sin(uTime * (5.0 + 7.0 * seed) + seed * 40.0));
  vGlow = (0.25 + 0.75 * smoothstep(0.0, 1.6, m)) * smoothstep(0.0, 0.2, m) * shimmer;
  vColor = starColor(bv);
  vRays = smoothstep(3.6, 6.2, m);
}`;

export const STAR_FRAGMENT = `
in vec3 vColor;
in float vGlow;
in float vRays;
out vec4 color;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = length(p);
  if (d > 1.0) discard;
  float core = exp(-d * d * 16.0), halo = pow(1.0 - d, 3.0) * 0.5;
  color = vec4((mix(vColor, vec3(1.0), core * 0.65) * core + vColor * halo) * vGlow * 1.3, 0.0);
  // The brightest stars get four fine rays, as they do to the eye.
  vec2 q = abs(p);
  float rays = exp(-q.y * 34.0) * pow(1.0 - q.x, 3.0) + exp(-q.x * 34.0) * pow(1.0 - q.y, 3.0);
  color.rgb += mix(vColor, vec3(1.0), 0.4) * rays * vRays * vGlow * 0.42 * (1.0 - d);
}`;

/** The low-poly figures. A facet is one shade, and the figure nearest the middle of the view lights up. */
export const FIGURE_VERTEX = `
${PROJECT}
in vec3 aAt;
in vec2 aLook;
uniform mat3 uToHorizon;
uniform float uGroups[90];
uniform float uDpr;
out float vShade;
out float vHigh;
void main() {
  vec3 view = toView(uToHorizon * aAt);
  float alpha = uGroups[int(aLook.y + 0.5)];
  gl_Position = view.z < -0.5 || alpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(toClip(view), 0.0, 1.0);
  gl_PointSize = 2.4 * uDpr;
  vShade = aLook.x / 255.0 * alpha;
  vHigh = aLook.x / 255.0;
}`;
export const FIGURE_FRAGMENT = `
in float vShade;
in float vHigh;
out vec4 color;
uniform float uDots;
void main() {
  if (uDots > 0.0) {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    color = vec4(vec3(0.6, 0.74, 1.0) * vShade * uDots * max(1.0 - d, 0.0), 0.0);
    return;
  }
  color = vec4(mix(vec3(0.2, 0.3, 0.78), vec3(0.62, 0.76, 1.0), vHigh * vHigh) * vShade * (0.35 + vHigh), 0.0);
}`;

export const LINE_VERTEX = `
${PROJECT}
in vec3 aFrom;
in vec3 aTo;
in float aGroup;
uniform mat3 uToHorizon;
uniform float uGroups[90];
uniform float uWidth;
uniform vec2 uViewport;
out float vSide;
out float vAlpha;
void main() {
  vec3 a = toView(uToHorizon * aFrom), b = toView(uToHorizon * aTo);
  if (min(a.z, b.z) < -0.6) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 p = toClip(a) * uViewport, q = toClip(b) * uViewport;
  vec2 along = normalize(q - p + 1e-6), across = vec2(-along.y, along.x);
  vSide = float(gl_VertexID & 1) * 2.0 - 1.0;
  vec2 at = mix(p, q, float(gl_VertexID >> 1)) + across * vSide * (uWidth + 1.0);
  vAlpha = uGroups[int(aGroup)];
  gl_Position = vec4(at / uViewport, 0.0, 1.0);
}`;

export const LINE_FRAGMENT = `
in float vSide;
in float vAlpha;
out vec4 color;
uniform vec3 uColor;
uniform float uWidth;
void main() {
  float edge = clamp((1.0 - abs(vSide)) * (uWidth + 1.0), 0.0, 1.0);
  color = vec4(uColor * vAlpha * edge, 0.0);
}`;

/** A square around one direction, sized in pixels. */
export const SPRITE_VERTEX = `
uniform vec2 uCenter, uSize;
uniform float uTurn;
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float c = cos(uTurn), s = sin(uTurn);
  gl_Position = vec4(uCenter + mat2(c, s, -s, c) * vAt * uSize.x / vec2(uSize.y, 1.0), 0.0, 1.0);
}`;

export const MOON_FRAGMENT = `
in vec2 vAt;
out vec4 color;
uniform float uPixel, uFade;
${MOON_GLSL}
void main() { color = moon(vAt * 1.04, uPixel) * vec4(vec3(1.2), uFade); }`;

export const PLANET_FRAGMENT = `
in vec2 vAt;
out vec4 color;
uniform sampler2D uAtlas;
uniform vec2 uCell;
uniform float uFade, uShade;
uniform vec3 uSunward;
void main() {
  vec2 uv = (uCell + vec2(vAt.x, -vAt.y) * 0.49 + 0.5) / vec2(4.0, 2.0);
  vec4 c = texture(uAtlas, uv);
  float light = dot(vec3(vAt, sqrt(max(1.0 - dot(vAt, vAt), 0.0))), uSunward);
  c.rgb *= mix(1.0, smoothstep(-0.02, 0.12, light), uShade);
  color = c * uFade;
}`;

export const SUN_FRAGMENT = `
in vec2 vAt;
out vec4 color;
uniform float uDisc;
void main() {
  float d = length(vAt);
  float disc = 1.0 - smoothstep(uDisc * 0.94, uDisc * 1.02, d);
  float glow = pow(max(1.0 - d, 0.0), 3.0) * 0.75;
  color = vec4(vec3(1.0, 0.95, 0.82) * disc + vec3(1.0, 0.76, 0.42) * glow, disc);
}`;

/** A soft patch of light for galaxies, nebulae and clusters. */
export const PATCH_FRAGMENT = `
in vec2 vAt;
out vec4 color;
uniform vec3 uColor;
void main() {
  float d = length(vAt);
  color = vec4(uColor * (exp(-d * d * 5.0) - 0.0067) * step(d, 1.0), 0.0);
}`;

export const GROUND_FRAGMENT = `
${UNPROJECT}
out vec4 color;
uniform float uOpacity, uDaylight;
uniform vec3 uHorizon;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
/** Smooth noise that repeats after \`period\`, so the skyline joins up behind you. */
float ridge(float x, float period) {
  float i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(mod(i, period)), hash(mod(i + 1.0, period)), f);
}
void main() {
  vec3 d = skyDirection();
  float turn = atan(d.x, d.y) / 6.2831853 + 0.5;
  float hills = 0.030 * ridge(turn * 9.0, 9.0) + 0.016 * ridge(turn * 31.0 + 3.0, 31.0);
  float trees = 0.006 * ridge(turn * 260.0, 260.0) + 0.004 * ridge(turn * 900.0, 900.0);
  float height = asin(clamp(d.z, -1.0, 1.0));
  float soft = max(fwidth(height), 0.0004);
  float far = smoothstep(soft, -soft, height - (hills - 0.006));
  float near = smoothstep(soft, -soft, height - (0.012 * ridge(turn * 14.0 + 5.0, 14.0) - 0.012 + trees));
  vec3 night = vec3(0.012, 0.016, 0.026);
  vec3 farColor = mix(night * 1.5 + uHorizon * 0.22, vec3(0.2, 0.27, 0.3), uDaylight);
  vec3 nearColor = mix(night, vec3(0.09, 0.13, 0.09), uDaylight) * (1.0 + 0.5 * smoothstep(-0.5, 0.0, height));
  float shown = max(far, near);
  color = vec4(mix(farColor, nearColor, near), 1.0) * shown * uOpacity;
}`;

/** Saturn's globe and rings at their real tilt. One unit is the outer edge of the rings. */
export const SATURN_FRAGMENT = `
in vec2 vAt;
out vec4 color;
uniform float uTilt, uFade, uPixel;
void main() {
  const float globe = 0.44;
  float s = sin(uTilt);
  float open = max(abs(s), 0.02);
  float ring = length(vec2(vAt.x, vAt.y / open));
  float blur = uPixel / open + 0.004;
  float band = smoothstep(0.54 - blur, 0.56 + blur, ring) * (1.0 - smoothstep(1.0 - blur, 1.0, ring));
  float gap = 1.0 - 0.85 * smoothstep(0.02 + blur, 0.0, abs(ring - 0.875));
  float tone = mix(0.42, 0.95, smoothstep(0.55, 0.72, ring)) * mix(1.0, 0.72, smoothstep(0.87, 0.89, ring));
  vec4 rings = vec4(vec3(0.93, 0.85, 0.70) * tone, 1.0) * band * gap * 0.95;
  vec2 g = vAt / vec2(globe, globe * 0.92);
  float r = length(g);
  float disc = 1.0 - smoothstep(1.0 - uPixel * 3.0, 1.0, r);
  float depth = sqrt(max(1.0 - r * r, 0.0));
  float latitude = g.y * cos(uTilt) - depth * s;
  float stripes = 0.92 + 0.06 * sin(latitude * 22.0) + 0.04 * sin(latitude * 47.0 + 1.0);
  vec4 body = vec4(vec3(0.95, 0.83, 0.61) * stripes * (0.35 + 0.65 * depth), 1.0) * disc;
  bool inFront = vAt.y * s < 0.0;
  color = inFront ? rings + body * (1.0 - rings.a) : body + rings * (1.0 - body.a);
  color *= uFade;
}`;
