/** Shaders for the opening. Every star's place is worked out from the time alone, so nothing is stored between frames. */
const PLACE = `
uniform sampler2D uCurve;
uniform float uTime, uSize, uFlat, uTilt, uYaw, uBurst;
uniform vec2 uView, uCentre;
const float EYE = 900.0;
const float STEPS = 512.0;

vec3 curve(float along, float across) {
  float at = fract(along) * STEPS;
  int a = int(at), b = (a + 1) % int(STEPS);
  vec3 outer = mix(texelFetch(uCurve, ivec2(a, 0), 0).xyz, texelFetch(uCurve, ivec2(b, 0), 0).xyz, fract(at));
  vec3 inner = mix(texelFetch(uCurve, ivec2(a, 1), 0).xyz, texelFetch(uCurve, ivec2(b, 1), 0).xyz, fract(at));
  return mix(outer, inner, across);
}

/** Seen from the front the curve is the Unite sign. Seen from above it is a circle. */
vec3 turned(vec3 p, float tilt, float yaw) {
  p.y *= 1.0 - uFlat;
  float c = cos(yaw), s = sin(yaw);
  p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
  c = cos(tilt); s = sin(tilt);
  p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  return p * uSize + vec3(uCentre, 0.0);
}

/** Pixels from the middle of the screen, and how much nearness enlarges things there. */
vec3 project(vec3 p) {
  float near = EYE / max(EYE - p.z, 1.0);
  return vec3(p.xy * near, near);
}`;

export const STAR_VERTEX = `
in vec4 aHome;
in vec4 aSeed;
out vec2 vAt;
out float vLength, vLight, vWarm;
uniform float uGather, uShutter, uStars, uRing, uOpen, uDust, uDial, uFlow, uTiltBefore, uYawBefore, uBurstBefore, uGatherTime, uSpin;
${PLACE}

vec3 place(float time, float tilt, float yaw, float burst, out float joined) {
  bool joins = aHome.w > 0.5;
  vec3 home = aHome.xyz + vec3(0.0, 0.0, joins ? 0.0 : 160.0 * time);
  // Those that join are spread evenly around the middle, whatever their depth.
  if (joins) home.xy *= length(uView) * (EYE - home.z) / EYE;
  home = mix(vec3(uCentre, 0.0), home, 0.015 + 0.985 * burst);
  // The last tenth never joins. It stays as the sky behind.
  float k = joins ? clamp((time - uGather - aSeed.x * 0.2) / (uGatherTime - 0.2), 0.0, 1.0) : 0.0;
  joined = k * k * k * (k * (k * 6.0 - 15.0) + 10.0);
  float swirl = -uSpin * joined, c = cos(swirl), s = sin(swirl);
  home.xy = mat2(c, s, -s, c) * home.xy;
  vec3 p = curve(aSeed.z + uFlow, aSeed.w);
  // A little loose at first, then drawn tight to the line.
  vec3 loose = fract(vec3(aSeed.y * 7.13, aSeed.x * 5.71, aSeed.y * 31.7 + aSeed.w * 17.3)) - 0.5;
  p += loose * (0.03 + 0.5 * pow(1.0 - joined, 2.0) + uDust * pow(aSeed.y, 3.0));
  if (uOpen > 0.0) {
    // Each star settles on the nearest tick of the Moon's dial. Every fourth tick is a night, and longer.
    float gap = 6.2831853 / 118.0;
    float tick = floor((atan(p.x, p.z) + uDial) / gap + 0.5);
    float angle = tick * gap - uDial;
    bool night = mod(tick + 118.0, 4.0) < 0.5;
    p = mix(p, vec3(sin(angle), 0.0, cos(angle)) * mix(night ? 0.91 : 0.935, 0.96, aSeed.w), uOpen);
  }
  return mix(home, turned(p, tilt, yaw), joined);
}

void main() {
  float joined, before;
  vec3 now = place(uTime, uTilt, uYaw, uBurst, joined);
  vec3 then = place(uTime - uShutter, uTiltBefore, uYawBefore, uBurstBefore, before);
  vec3 head = project(now), tail = project(then);
  vec2 way = head.xy - tail.xy;
  float far = length(way);
  vec2 along = far > 0.01 ? way / far : vec2(1.0, 0.0);
  way = along * min(far, 130.0);
  vLength = length(way);
  float grain = 0.45 + 1.1 * pow(fract(aSeed.x * 57.3 + aSeed.w), 5.0);
  float radius = clamp(grain * mix(1.5, 1.0, joined) * pow(head.z, 0.6), 0.45, 3.2) * 1.5;
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 local = vec2(mix(-radius, vLength + radius, corner.x), (corner.y * 2.0 - 1.0) * radius);
  vec2 at = head.xy - way + along * local.x + vec2(-along.y, along.x) * local.y;
  vAt = local / radius;
  vLength /= radius;
  vWarm = fract(aSeed.y * 13.1);
  float inFront = smoothstep(880.0, 500.0, now.z) * step(then.z, 890.0);
  float depth = mix(smoothstep(0.08, 0.26, head.z), 0.62 + 0.38 * clamp(now.z / uSize, -1.0, 1.0), joined);
  float twinkle = 0.75 + 0.25 * sin(uTime * 5.0 + aSeed.x * 60.0);
  vLight = inFront * depth * twinkle * (0.35 + grain * 0.65) * mix(uStars * (aHome.w > 0.5 ? 0.7 : smoothstep(0.4, 0.9, uBurst)), uRing, joined) / (1.0 + vLength * 0.05);
  gl_Position = vec4(at / uView, 0.0, 1.0);
}`;

export const STAR_FRAGMENT = `
in vec2 vAt;
in float vLength, vLight, vWarm;
out vec4 color;
uniform vec3 uTint;
void main() {
  float d = length(vec2(vAt.x - clamp(vAt.x, 0.0, vLength), vAt.y));
  float light = pow(max(1.0 - d, 0.0), 1.6) * vLight * mix(0.35, 1.0, clamp(vAt.x / max(vLength, 0.001), 0.0, 1.0));
  color = vec4(mix(vec3(0.72, 0.81, 1.0), vec3(1.0, 0.9, 0.76), vWarm) * uTint * light, light * 0.6);
}`;

/** The sign itself: a ribbon along the same curve, lit more where it is nearer. */
export const SIGN_VERTEX = `
out float vNear, vAlong;
out float vAcross;
${PLACE}
void main() {
  float along = float(gl_VertexID / 2) / STEPS;
  vAcross = float(gl_VertexID & 1);
  vec3 p = turned(curve(along, vAcross), uTilt, uYaw);
  vNear = p.z / uSize;
  vAlong = along;
  gl_Position = vec4(project(p).xy / uView, 0.0, 1.0);
}`;

export const SIGN_FRAGMENT = `
in float vNear, vAlong, vAcross;
out vec4 color;
uniform vec3 uTint;
uniform float uSolid, uSweep;
void main() {
  float edge = min(vAcross, 1.0 - vAcross);
  float cover = smoothstep(0.0, max(fwidth(vAcross) * 1.3, 0.001), edge) * uSolid;
  // The line draws itself once around, with a brighter tip.
  cover *= smoothstep(0.0, 0.03, uSweep * 1.05 - vAlong);
  float tip = smoothstep(0.12, 0.0, abs(uSweep * 1.05 - vAlong)) * step(uSweep, 0.999);
  vec3 light = vec3(0.925, 0.902, 0.847) * (0.8 + 0.2 * clamp(vNear, -1.0, 1.0)) + tip * 0.25;
  color = vec4(light * uTint, 1.0) * cover;
}`;
