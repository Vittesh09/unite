/** Stars on a real dome, seen by a camera that can sit inside it or drop out below. */
const DOME = `
uniform mat3 uFrame;
uniform vec2 uView, uCentre;
uniform float uTilt, uYaw, uDistance, uFocal, uTurn, uDome, uPixel;

/** Pixels from the middle of the picture, then depth, then height above the horizon. */
vec4 seen(vec3 star, float turn) {
  float c = cos(turn), s = sin(turn);
  vec3 p = uFrame * vec3(c * star.x - s * star.y, s * star.x + c * star.y, star.z);
  float up = p.z;
  c = cos(uYaw); s = sin(uYaw);
  p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  c = cos(uTilt); s = sin(uTilt);
  p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z);
  float depth = uDistance + p.z;
  return vec4(p.xy * uFocal / max(depth, 0.02) + uCentre, depth, up);
}
/** Under the horizon stars go out as the sky becomes a dome. */
float shown(vec4 at) { return smoothstep(0.03, 0.12, at.z) * mix(1.0, smoothstep(-0.01, 0.01, at.w), uDome); }
vec3 tint(float bv) {
  vec3 cool = mix(vec3(0.66, 0.76, 1.0), vec3(1.0, 0.98, 0.98), smoothstep(-0.2, 0.55, bv));
  return mix(cool, vec3(1.0, 0.72, 0.42), smoothstep(0.55, 1.7, bv));
}`;

export const POINT_VERTEX = `
in vec3 aStar;
in vec2 aLook;
out vec4 vColor;
${DOME}
void main() {
  vec4 at = seen(aStar, uTurn);
  float mag = aLook.x * 10.2 - 2.0;
  float size = 1.24 * pow(10.0, -0.135 * (mag + 1.0)) * uPixel * clamp(pow(1.0 / max(at.z, 0.1), 0.4), 0.7, 1.7);
  float drawn = max(size * 1.7, 1.6);
  float light = shown(at) * min(1.0, size * 1.7 / drawn + 0.15) * (mag > 6.0 ? 0.45 : mag > 4.5 ? 0.75 : 1.0);
  vColor = vec4(tint(aLook.y * 2.55 - 0.5), 1.0) * light;
  gl_PointSize = drawn;
  gl_Position = light > 0.0 ? vec4(at.xy / uView, 0.0, 1.0) : vec4(2.0, 2.0, 0.0, 1.0);
}`;
export const POINT_FRAGMENT = `
in vec4 vColor;
out vec4 color;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  color = vColor * smoothstep(1.0, 0.35, d);
}`;

/** Each bright star's path over the last moment, as a ribbon that thins out behind it. */
export const TRAIL_STEPS = 16;
export const TRAIL_VERTEX = `
in vec3 aStar;
in vec2 aLook;
out vec4 vColor;
uniform float uSweep;
${DOME}
void main() {
  float back = float(gl_VertexID / 2) / ${TRAIL_STEPS}.0;
  vec4 at = seen(aStar, uTurn + uSweep * back);
  vec4 next = seen(aStar, uTurn + uSweep * (back + 0.02));
  vec2 way = next.xy - at.xy;
  vec2 side = length(way) > 0.001 ? normalize(vec2(-way.y, way.x)) : vec2(0.0);
  float mag = aLook.x * 10.2 - 2.0;
  float width = max(0.7, 0.62 * pow(10.0, -0.135 * (mag + 1.0)) * uPixel);
  vec2 place = at.xy + side * (float(gl_VertexID & 1) * 2.0 - 1.0) * width;
  float light = shown(at) * step(0.12, next.z) * pow(1.0 - back, 1.6) * min(1.0, abs(uSweep) * 8.0) * mix(0.75, 0.22, smoothstep(0.0, 5.2, mag));
  vColor = vec4(tint(aLook.y * 2.55 - 0.5), 1.0) * light;
  gl_Position = vec4(place / uView, 0.0, 1.0);
}`;
export const TRAIL_FRAGMENT = `
in vec4 vColor;
out vec4 color;
void main() { color = vColor; }`;
