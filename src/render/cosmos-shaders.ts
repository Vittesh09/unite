/** Shaders for Explore: one solid globe that can be cut open, and a cloud of particles that takes any shape. */
import { MOON_GLSL } from './moon-shader';

const NOISE = `
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return 0.5 * noise3(p) + 0.27 * noise3(p * 2.1 + 7.0) + 0.14 * noise3(p * 4.3 + 3.0) + 0.09 * noise3(p * 8.9); }`;

export const GLOBE_VERTEX = `
out vec2 vAt;
uniform vec2 uFrame;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
  vAt = corner * uFrame;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

/** uKind: 0 rock, 1 banded gas, 2 the Moon, 3 the Sun, 4 Saturn, 5 smooth ice giant. */
export const GLOBE_FRAGMENT = `
in vec2 vAt;
out vec4 color;
uniform int uKind, uLayers;
uniform float uDistance, uFocus, uRadius, uPixel, uShown, uCut, uCore, uTime;
uniform vec2 uCell;
uniform mat3 uSpin, uTilt;
uniform vec3 uAir;
uniform float uDepth[6];
uniform vec3 uHeat[6];
uniform sampler2D uAtlas;
${MOON_GLSL}
${NOISE}

vec3 photo(vec3 s) {
  // The pictures show one side, so the far side repeats it, and their dark edges are left out.
  float lon = atan(s.x, s.z);
  float fold = asin(sin(lon)) * 0.74, lat = asin(clamp(s.y, -1.0, 1.0)) * 0.8;
  vec2 p = vec2(cos(lat) * sin(fold), sin(lat));
  return textureLod(uAtlas, (uCell + vec2(p.x, -p.y) * 0.485 + 0.5) / vec2(4.0, 2.0), 0.0).rgb;
}

vec3 ground(vec3 s) {
  if (uKind == 2) {
    vec2 uv = vec2(atan(s.x, s.z) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(s.y, -1.0, 1.0)) / PI);
    vec2 seam = vec2(fract(uv.x + 0.5), uv.y);
    vec2 dx = dFdx(uv), dy = dFdy(uv), sx = dFdx(seam), sy = dFdy(seam);
    if (dot(sx, sx) < dot(dx, dx)) dx = sx;
    if (dot(sy, sy) < dot(dy, dy)) dy = sy;
    return pow(textureGrad(uMap, uv, dx, dy).rgb, vec3(1.25)) * 1.5;
  }
  if (uKind == 3) {
    float grain = fbm(s * 9.0 + vec3(0.0, uTime * 0.05, 0.0)), swirl = fbm(s * 2.4 + grain * 1.3 - uTime * 0.02);
    float spots = smoothstep(0.28, 0.2, fbm(s * 3.1 + 11.0)) * smoothstep(0.7, 0.3, abs(s.y));
    vec3 c = mix(vec3(0.75, 0.17, 0.01), vec3(1.0, 0.58, 0.12), smoothstep(0.3, 0.62, swirl));
    c = mix(c, vec3(1.0, 0.88, 0.55), smoothstep(0.55, 0.78, grain) * 0.8);
    return c * (1.0 - 0.75 * spots) * 1.25;
  }
  if (uKind == 4) {
    float y = s.y + 0.012 * fbm(s * vec3(3.0, 14.0, 3.0));
    float bands = 0.88 + 0.07 * sin(y * 21.0) + 0.05 * sin(y * 47.0 + 1.0) + 0.05 * sin(y * 9.0);
    return mix(vec3(0.96, 0.84, 0.62), vec3(0.72, 0.62, 0.48), smoothstep(0.55, 1.0, abs(s.y))) * bands;
  }
  if (uKind == 1) {
    // Jupiter has a map of one side, so everything keeps its true latitude. The far side mirrors it.
    vec2 at = vec2(asin(clamp(sin(atan(s.x, s.z)), -1.0, 1.0)), -asin(clamp(s.y, -1.0, 1.0))) / PI;
    return textureLod(uAtlas, (uCell + at * 0.99 + 0.5) / vec2(4.0, 2.0), 0.0).rgb * 0.95;
  }
  vec3 c = photo(s);
  if (uKind == 0) c *= 0.82 + 0.42 * fbm(s * 11.0) * (0.7 + 0.6 * noise3(s * 42.0));
  return c;
}

/** Colour of the inside at distance r from the centre, layer by layer. */
vec3 inside(float r, vec3 at) {
  vec3 c = uHeat[0];
  float line = 0.0;
  for (int i = 1; i < uLayers; i += 1) {
    float wobble = r + (fbm(at * 6.0) - 0.45) * 0.012;
    c = mix(c, uHeat[i], smoothstep(uDepth[i] + 0.012, uDepth[i] - 0.012, wobble));
    line += smoothstep(0.009, 0.0, abs(r - uDepth[i]));
  }
  float glow = exp(-max(r - uCore, 0.0) * 5.0) * 0.45;
  return c * (0.72 + 0.55 * fbm(at * 14.0)) + uHeat[uLayers - 1] * glow + line * 0.16;
}

void main() {
  color = vec4(0.0);
  vec3 from = vec3(0.0, 0.0, uDistance) / uRadius, ray = normalize(vec3(vAt, -uFocus));
  float along = -dot(from, ray), miss2 = dot(from, from) - along * along;
  float miss = sqrt(max(miss2, 0.0));
  float px = uPixel / uRadius;
  vec3 sun = uKind == 3 ? vec3(0.0) : uSun;
  // Light just past the edge: air, or the Sun's corona.
  float past = max(miss - 1.0, 0.0);
  vec3 halo = uAir * exp(-past * (uKind == 3 ? 5.5 : 16.0)) * smoothstep(0.96, 1.0, miss) * (uKind == 3 ? 0.9 : 0.45 + 0.55 * max(dot(normalize(vAt + 1e-5), uSun.xy), 0.0));
  if (uKind == 3) halo *= 0.7 + 0.6 * fbm(vec3(normalize(vAt + 1e-5) * 3.0, uTime * 0.07 + past * 1.5));
  vec4 result = vec4(halo, 0.0);
  float depth = 1e6;

  if (miss < 1.0 + px) {
    float t = along - sqrt(max(1.0 - miss2, 0.0));
    vec3 hit = from + ray * t;
    vec3 c = vec3(0.0);
    bool open = false;
    if (uCut > 0.001) {
      // The wedge turns with the finger, but not with the surface.
      vec3 p = uTilt * hit, o = uTilt * from, d = uTilt * ray;
      float a0 = -1.2, a1 = a0 + 1.95 * uCut, at = atan(p.x, p.z);
      if (at > a0 && at < a1) {
        float best = 1e6;
        for (int k = 0; k < 2; k += 1) {
          float a = k == 0 ? a0 : a1;
          vec3 way = vec3(sin(a), 0.0, cos(a)), face = vec3(cos(a), 0.0, -sin(a));
          float u = -dot(o, face) / dot(d, face);
          vec3 q = o + d * u;
          float r = length(q);
          if (u > 0.0 && r < 1.0 && dot(q, way) > 0.0 && u < best) {
            best = u;
            float shade = 0.72 + 0.28 * abs(dot(d, face));
            c = inside(r, q) * shade * smoothstep(0.0, 0.05, r - uCore + 0.05);
          }
        }
        float m2 = dot(o, o) - along * along;
        if (m2 < uCore * uCore) {
          float u = along - sqrt(uCore * uCore - m2);
          vec3 q = (o + d * u) / uCore;
          float limb = -dot(q, d);
          if (u < best) {
            best = u;
            float boil = fbm(q * 4.0 + vec3(0.0, uTime * 0.08, 0.0));
            c = uHeat[uLayers - 1] * (0.55 + 1.1 * boil) * (0.55 + 0.6 * limb) + vec3(1.0, 0.75, 0.4) * smoothstep(0.62, 0.8, boil) * 0.5;
          }
        }
        open = best < 1e5;
        t = open ? best : t;
      }
    }
    if (!open) {
      vec3 s = uSpin * hit;
      c = ground(s);
      if (uKind == 3) c *= 0.55 + 0.45 * sqrt(max(-dot(hit, ray), 0.0));
      else {
        float lit = dot(hit, uSun);
        float day = smoothstep(-0.08, 0.5, lit);
        c *= 0.03 + 1.12 * mix(day, 1.0, uCut * 0.35);
        float rim = pow(1.0 - max(-dot(hit, ray), 0.0), 3.0);
        c += uAir * rim * day * 0.8;
      }
    }
    float edge = 1.0 - smoothstep(1.0 - px, 1.0 + px, miss);
    result = mix(result, vec4(c, 1.0), edge);
    depth = t;
  }

  if (uKind == 4) {
    vec3 o = uSpin * from, d = uSpin * ray;
    float u = -o.y / d.y;
    vec3 q = o + d * u;
    float r = length(q.xz), soft = fwidth(r) + 0.004;
    float band = smoothstep(1.24 - soft, 1.24 + soft, r) * (1.0 - smoothstep(2.27 - soft, 2.27 + soft, r));
    // Seen edge on, the rings' own horizon would draw a faint line right across the sky.
    if (u > 0.0 && r < 2.6 && band > 0.0) {
      float fine = 0.75 + 0.35 * noise3(vec3(r * 60.0, 0.0, 0.0)) + 0.2 * noise3(vec3(r * 170.0, 3.0, 0.0));
      float tone = mix(0.25, 0.95, smoothstep(1.3, 1.6, r)) * fine;
      float gap = 1.0 - 0.92 * smoothstep(0.045, 0.02, abs(r - 1.99));
      vec3 lightIn = uSpin * uSun;
      float back = dot(q, lightIn), off = length(q - lightIn * back);
      float shadow = back < 0.0 ? smoothstep(0.97, 1.03, off) : 1.0;
      float alpha = band * gap * clamp(tone, 0.0, 0.95);
      vec4 ring = vec4(vec3(0.92, 0.83, 0.68) * (0.15 + 0.95 * shadow) * tone, 1.0) * alpha;
      result = u < depth ? ring + result * (1.0 - ring.a) : result + ring * (1.0 - result.a);
    }
  }
  color = result * uShown;
}`;

export const DUST_VERTEX = `
in vec3 aFrom;
in vec3 aTo;
in vec4 aFromLook;
in vec4 aToLook;
uniform mat3 uSpin;
uniform vec2 uFrame;
uniform float uMorph, uDistance, uFocus, uHalf, uTime, uGlobe, uBright, uCalm;
out vec3 vColor;
out float vSoft;
void main() {
  float id = float(gl_VertexID);
  float seed = fract(sin(id * 12.9898) * 43758.5453);
  float t = smoothstep(seed * 0.4, seed * 0.4 + 0.6, uMorph);
  float mid = sin(t * 3.14159265) * (1.0 - uCalm);
  vec3 p = mix(aFrom, aTo, t);
  // Between shapes the dust swings out and round, then settles.
  float angle = mid * (1.1 + seed);
  p.xz = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * p.xz * (1.0 + mid * (0.35 + 0.7 * seed));
  p.y += mid * (seed - 0.5) * 0.9;
  p += 0.006 * vec3(sin(uTime * 0.6 + id), cos(uTime * 0.5 + id * 1.7), sin(uTime * 0.4 + id * 2.3)) * (1.0 - uCalm);
  vec3 v = uSpin * p;
  float near = uDistance - v.z;
  vec4 look = mix(aFromLook, aToLook, t);
  vec2 at = v.xy * uFocus / near;
  gl_Position = near < 0.15 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(at / uFrame, 0.0, 1.0);
  float size = look.a * 40.0;
  gl_PointSize = clamp(size * 0.0042 * uHalf * uFocus / near, 1.0, 190.0);
  vSoft = smoothstep(5.0, 14.0, size);
  float hidden = v.z < 0.0 ? 1.0 - smoothstep(uGlobe * 1.0, uGlobe * 1.05, length(v.xy) * uDistance / near) : 1.0 - smoothstep(0.02, 0.05, length(v) - uGlobe);
  float twinkle = 0.75 + 0.25 * sin(uTime * (1.0 + 2.0 * seed) + seed * 40.0) * (1.0 - uCalm);
  vColor = look.rgb * twinkle * (uGlobe > 0.0 ? 1.0 - hidden : 1.0) * mix(1.0, 0.07, vSoft) * uBright;
}`;
export const DUST_FRAGMENT = `
in vec3 vColor;
in float vSoft;
out vec4 color;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float grain = exp(-d * d * 5.0), haze = pow(1.0 - d * d, 2.0);
  color = vec4(vColor * mix(grain, haze, vSoft), 0.0);
}`;
