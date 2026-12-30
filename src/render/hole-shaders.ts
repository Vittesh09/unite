/** Everything here looks paths of light up in the tables of `explore/light-paths.ts`, so even a modest phone can draw it. */
import { NEAREST, REACH, ROWS, STEPS } from '../explore/light-paths';

const COMMON = `
precision highp sampler2D;
uniform sampler2D uAlong, uOut;
uniform vec3 uEye, uRight, uUp, uAhead, uAxis;
uniform float uFar, uEdge, uFocal, uGlow;
uniform vec2 uSpan, uSize, uShift;
const float PI = 3.14159265;
const float ROWS = ${ROWS}.0;
float rowOf(float angle) {
  float x = angle - uEdge;
  float side = step(0.0, x);
  return side * ROWS + clamp(log(1.0 + abs(x) / ${NEAREST.toExponential()}) / mix(uSpan.x, uSpan.y, side), 0.0, 1.0) * (ROWS - 1.0);
}
float outOf(float row) {
  int i = int(row);
  float b = texelFetch(uOut, ivec2(min(i + 1, ${2 * ROWS - 1}), 0), 0).r;
  float a = texelFetch(uOut, ivec2(i, 0), 0).r;
  return mix(a, b, row - float(i));
}
float along(float row, float turn) { return texture(uAlong, vec2((turn / ${REACH.toFixed(8)} * ${STEPS - 1}.0 + 0.5) / ${STEPS}.0, (row + 0.5) / (2.0 * ROWS))).r; }
/** Where this path first meets the plane of the gas. It meets it again every half turn. */
float firstMeeting(vec3 a, vec3 b) { float p = atan(-dot(uAxis, a), dot(uAxis, b)); return p < 0.0 ? p + PI : p; }
`;

export const HOLE_FRAGMENT = `${COMMON}
in vec2 vAt;
out vec4 color;
uniform sampler2D uMilky, uGas;
uniform vec3 uSide, uFront;
uniform float uTime, uSky, uLoud;
/** Gas at this heat, in red, green and blue. */
vec3 heat(float k) { return vec3(1.0, 1.05, 1.2) / (exp(vec3(23587.0, 26644.0, 31622.0) / max(k, 300.0)) - 1.0); }
vec4 gas(vec3 at, float r, float spin, float soft) {
  if (r < 6.0 || r > 19.0) return vec4(0.0);
  float turn = atan(dot(at, uFront), dot(at, uSide)) / (2.0 * PI);
  float speed = pow(r, -1.5);
  float n = 0.0;
  // The inside overtakes the outside and would wind the gas up without end, so two layers take turns.
  for (int k = 0; k < 2; k++) {
    float q = uTime / 95.0 + float(k) * 0.5, c = floor(q), f = q - c;
    n += (1.0 - abs(2.0 * f - 1.0)) * textureLod(uGas, vec2(turn - speed * (f - 0.5) * 95.0 / (2.0 * PI) + c * 0.37 + float(k) * 0.5, log(r) * 0.55 + c * 0.173 + float(k) * 0.31), soft).r;
  }
  float edge = smoothstep(6.0, 6.5, r) * (1.0 - smoothstep(11.8, 19.0, r));
  float thick = smoothstep(0.36, 0.68, n);
  thick *= thick;
  // Coming toward us it is brighter and hotter, going away dimmer. The pull of the hole reddens all of it.
  float shift = sqrt(1.0 - 3.0 / r) / (1.0 - speed * spin);
  float x = 6.0 / r;
  float warm = pow(x, 0.75) * pow(max(1.0 - sqrt(5.58 / r), 0.0), 0.25) / 0.488;
  vec3 light = heat(3550.0 * (0.42 + 0.58 * warm) * shift * (0.9 + 0.2 * n)) * uGlow * (0.25 + 1.6 * thick) * edge * (1.0 + 0.8 * uLoud);
  return vec4(light, 1.0 - exp(-3.2 * (0.1 + 1.5 * thick) * edge));
}
vec4 look(vec3 a, vec3 b, float angle) {
  float row = rowOf(angle), end = row >= ROWS ? outOf(row) : 1e3, left = 1.0;
  float spin = -uFar * sin(angle) / sqrt(1.0 - 2.0 / uFar) * dot(cross(a, b), uAxis);
  vec3 sum = vec3(0.0);
  float p = firstMeeting(a, b);
  for (int k = 0; k < 3; k++) {
    if (p >= end) break;
    float u = along(row, p);
    if (u > 0.49) break;
    if (u > 0.01) {
      vec4 g = gas(a * cos(p) + b * sin(p), 1.0 / u, spin, k == 0 ? 0.0 : k == 1 ? 1.5 : 3.0);
      sum += left * g.a * g.rgb;
      left *= 1.0 - g.a;
    }
    p += PI;
  }
  if (row < ROWS) return vec4(sum, 0.0);
  if (left > 0.004) {
    vec3 d = a * cos(end) + b * sin(end);
    vec3 far = textureLod(uMilky, vec2(0.5 - atan(d.y, d.x) / (2.0 * PI), 0.5 - asin(clamp(d.z, -1.0, 1.0)) / PI), 0.0).rgb;
    sum += left * uSky * far * far * 0.9;
  }
  return vec4(sum, left);
}
void main() {
  vec2 at = vAt * uSize * 0.5 / uFocal + uShift;
  vec3 d = normalize(uAhead + uRight * at.x + uUp * at.y);
  float c = dot(d, uEye);
  vec3 b = d - uEye * c;
  float s = length(b);
  b /= s + 1e-9;
  float angle = atan(s, -c);
  vec4 seen;
  // The thin ring of light is finer than a pixel, so there each is looked at five times.
  if (abs(angle - uEdge) * uFocal < 4.0) {
    seen = vec4(0.0);
    for (int i = 0; i < 5; i++) seen += look(uEye, b, angle + (float(i) - 2.0) / 5.0 / uFocal) / 5.0;
  } else seen = look(uEye, b, angle);
  color = vec4(pow(1.0 - exp(-seen.rgb), vec3(1.0 / 2.2)), seen.a);
}`;

/** Each star is seen twice, once round either side of the hole. The second is usually too faint to notice. */
export const STAR_VERTEX = `${COMMON}
in vec4 aStar;
in vec3 aTint;
out vec3 vTint;
uniform float uStars, uPoint;
float angleOf(float row) { float side = step(ROWS, row); float x = ${NEAREST.toExponential()} * (exp((row - side * ROWS) / (ROWS - 1.0) * mix(uSpan.x, uSpan.y, side)) - 1.0); return side > 0.5 ? uEdge + x : uEdge - x; }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 1.0;
  vTint = vec3(0.0);
  float c = dot(aStar.xyz, uEye);
  vec3 b = aStar.xyz - uEye * c;
  float s = length(b);
  if (s < 1e-5) return;
  b /= s;
  float want = atan(s, c);
  if (gl_InstanceID == 1) { want = 2.0 * PI - want; b = -b; }
  int lo = ${ROWS}, hi = ${2 * ROWS - 1};
  if (want > texelFetch(uOut, ivec2(lo, 0), 0).r) return;
  for (int i = 0; i < 9; i++) { if (hi - lo < 2) break; int m = (lo + hi) / 2; if (texelFetch(uOut, ivec2(m, 0), 0).r > want) lo = m; else hi = m; }
  float o0 = texelFetch(uOut, ivec2(lo, 0), 0).r, o1 = texelFetch(uOut, ivec2(hi, 0), 0).r;
  float a0 = angleOf(float(lo)), a1 = angleOf(float(hi));
  float angle = mix(a0, a1, clamp((o0 - want) / max(o0 - o1, 1e-7), 0.0, 1.0));
  vec3 d = -uEye * cos(angle) + b * sin(angle);
  float z = dot(d, uAhead);
  if (z < 0.05) return;
  vec2 p = (vec2(dot(d, uRight), dot(d, uUp)) / z - uShift) * uFocal;
  // Bending also gathers light: a star behind the hole looks brighter.
  float gather = min(sin(angle) / (s + 1e-4) * abs((a1 - a0) / max(o0 - o1, 1e-7)), 14.0);
  float light = pow(10.0, -0.33 * (aStar.w - 3.2)) * uStars * gather;
  if (light < 0.02) return;
  gl_Position = vec4(p / uSize * 2.0, 0.0, 1.0);
  gl_PointSize = uPoint * (3.4 + min(log(1.0 + light), 3.0) * 1.5);
  vTint = aTint * min(1.0, sqrt(light) * 0.95);
}`;
