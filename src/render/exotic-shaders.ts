/** The other strange things in Explore. Each is worked out for every pixel, from a few plain shapes, so that a modest phone can draw it. One is as wide as the view is meant to show. */
const HEAD = `
precision highp sampler2D;
in vec2 vAt;
out vec4 color;
uniform sampler2D uMilky, uGas;
uniform vec2 uSize;
uniform float uTime, uGlow, uHalf;
/** Turns the view onto the thing itself, which stands upright along y. */
uniform mat3 uSpin;
const float PI = 3.14159265;
float cloud(vec2 p, float soft) { return textureLod(uGas, p, soft).r; }
/** Clouds all round, with no seams. */
float around(vec3 s, float size, float soft) {
  vec3 w = abs(s); w = w * w * w; w /= w.x + w.y + w.z;
  return cloud(s.yz * size + 0.1, soft) * w.x + cloud(s.zx * size + 0.4, soft) * w.y + cloud(s.xy * size + 0.7, soft) * w.z;
}
/** The sky behind, faint. */
vec3 behind(vec3 d) {
  vec3 far = textureLod(uMilky, vec2(0.5 - atan(d.z, d.x) / (2.0 * PI), 0.5 - asin(clamp(d.y, -1.0, 1.0)) / PI), 0.0).rgb;
  return far * far * 0.3;
}
/** Light from a line that starts in the middle and goes along \`way\`: how close the ray comes to it, and how far out. */
vec2 toLine(vec3 o, vec3 d, vec3 way, out float across) {
  float b = dot(d, way), e = dot(d, o), f = dot(way, o), k = max(1.0 - b * b, 1e-4);
  float s = max((f - b * e) / k, 0.0);
  float t = max(b * s - e, 0.0);
  across = sqrt(k);
  return vec2(length(o + d * t - way * s), s);
}
vec4 look(vec3 o, vec3 d);
void main() {
  vec2 p = vAt * uSize * 0.5 / uHalf;
  vec4 seen = look(uSpin * vec3(0.0, 0.0, 3.6), uSpin * normalize(vec3(p, -2.66)));
  color = vec4(pow(1.0 - exp(-max(seen.rgb, 0.0)), vec3(1.0 / 2.2)), seen.a);
}
`;

/** The Crab's own shape, as Chandra and Hubble see it: rings of wisps round its waist, a thin jet from each end, and threads of the star that blew up. */
export const PULSAR = `${HEAD}
uniform vec3 uBeam;
vec4 look(vec3 o, vec3 d) {
  vec3 sum = behind(d);
  float near = -dot(o, d), q = length(o + d * near);
  // Threads of the wreck, on a rough shell all round, wider than the view.
  float b = near * near - dot(o, o) + 6.2;
  if (b > 0.0) for (int k = 0; k < 2; k++) {
    vec3 s = normalize(o + d * (near + (k == 0 ? -1.0 : 1.0) * sqrt(b)));
    float n = around(s + 0.12 * around(s, 0.5, 2.0), 0.5, 0.0), m = around(s.zxy, 0.85, 0.0), here = around(s.yzx, 0.3, 1.0);
    // Two sets of threads that cross.
    float thread = exp(-pow((n - 0.5) / 0.016, 2.0)) + 0.7 * exp(-pow((m - 0.52) / 0.013, 2.0));
    // Its glow is blue in the middle and gone toward the sides.
    float rim = exp(-q * q * 0.75);
    sum += (vec3(1.0, 0.36, 0.14) * thread * smoothstep(0.4, 0.58, here) * (k == 0 ? 0.3 : 0.42) + vec3(0.05, 0.12, 0.36) * n * n * 0.7) * rim;
  }
  // Wisps move out through the plane of its waist, and those coming toward us are brighter.
  float t = -o.y / d.y;
  if (t > 0.0) {
    vec3 at = o + d * t;
    float r = length(at.xz), a = atan(at.z, at.x) / (2.0 * PI);
    float n = cloud(vec2(a * 2.0, r * 0.35 - uTime * 0.006), 0.0);
    float rings = 0.0;
    for (int k = 0; k < 5; k++) { float f = fract(uTime * 0.035 + float(k) / 5.0), c = 0.2 + 0.72 * f; rings += exp(-pow((r - c + 0.05 * (n - 0.5)) / (0.012 + 0.03 * f), 2.0)) * sin(f * PI); }
    float torus = exp(-pow((r - 0.66) / 0.17, 2.0));
    float toward = 1.0 - 0.55 * dot(at / max(r, 0.01), d);
    float edge = smoothstep(0.1, 0.2, r) * smoothstep(1.1, 0.7, r);
    sum += vec3(0.32, 0.52, 1.0) * (rings * 0.62 + torus * (0.18 + 0.5 * n)) * edge * pow(toward, 2.0) * min(1.0, abs(d.y) * 2.4 + 0.25);
  }
  float across;
  for (int k = 0; k < 2; k++) {
    float way = k == 0 ? 1.0 : -1.0;
    vec2 jet = toLine(o, d, normalize(vec3(0.05 * sin(uTime * 0.13) * way, way, 0.04)), across);
    float w = 0.018 + 0.05 * jet.y;
    sum += vec3(0.45, 0.5, 1.0) * exp(-pow(jet.x / w, 2.0)) * exp(-jet.y * 1.9) * smoothstep(0.02, 0.12, jet.y) * (0.6 + 0.9 * cloud(vec2(jet.y * 0.5 - uTime * 0.03, 0.3 * way), 1.0));
    // The beams: like a lighthouse, brightest when one sweeps past us.
    vec2 beam = toLine(o, d, uBeam * way, across);
    w = 0.008 + 0.1 * beam.y;
    float full = min(1.0 / max(across, 0.22), 4.0);
    sum += (vec3(0.75, 0.88, 1.0) * exp(-pow(beam.x / w, 2.0)) + vec3(0.2, 0.32, 0.6) * exp(-pow(beam.x / (w * 2.4), 2.0)) * 0.4) * exp(-beam.y * 1.25) * full * 0.75;
  }
  sum += vec3(0.8, 0.9, 1.0) * (0.0035 / (q * q + 0.0007) + 0.02 / (q + 0.12) * exp(-q * 2.0));
  return vec4(sum * uGlow, 1.0);
}`;

/** A ball of the densest stuff there is, with cracks in its crust. Its magnetic field is drawn over it in points, see below. */
export const MAGNETAR = `${HEAD}
uniform vec4 uQuake;
vec4 look(vec3 o, vec3 d) {
  vec3 sum = behind(d);
  float left = 1.0;
  float near = -dot(o, d), q = length(o + d * near), b = near * near - dot(o, o) + 0.36 * 0.36;
  float flare = uQuake.w;
  if (b > 0.0) {
    vec3 s = normalize(o + d * (near - sqrt(b)));
    float face = max(-dot(s, d), 0.0);
    float n = around(s, 0.32, 0.0);
    float c = abs(n - 0.5), crack = exp(-pow(c / 0.007, 2.0)) + 0.4 * exp(-c / 0.03);
    float pole = smoothstep(0.72, 1.0, abs(s.y));
    float quake = exp(-pow(distance(s, uQuake.xyz) / 0.55, 2.0)) * flare;
    vec3 skin = vec3(0.02, 0.03, 0.10) + vec3(0.12, 0.16, 0.55) * n * n + vec3(0.6, 0.75, 1.0) * crack * (0.5 + 1.6 * quake) + vec3(0.75, 0.6, 1.0) * pole * 0.45 + vec3(1.0, 0.92, 0.85) * quake * 1.5;
    skin = skin * (0.35 + 0.75 * face) + vec3(0.35, 0.42, 1.0) * pow(1.0 - face, 3.0) * 0.9;
    float cover = smoothstep(0.0, 1.3 / uHalf, b);
    sum = mix(sum + vec3(0.18, 0.2, 0.55), skin, cover);
    left = 1.0 - cover;
  } else sum += vec3(0.32, 0.36, 1.0) * exp(-(q - 0.36) * 9.0) * 0.55;
  // A quake throws out a burst of light.
  float hit = length(cross(d, uQuake.xyz * 0.42 - o));
  sum += vec3(0.85, 0.75, 1.0) * flare * (0.008 / (hit * hit + 0.02) * exp(-hit * 2.2) + 0.03 * exp(-q * 2.6)) * (left > 0.5 || dot(uQuake.xyz, d) < 0.0 ? 1.0 : 0.0);
  return vec4(sum * uGlow, left);
}`;

/** Points along the loops of the field, from pole to pole. Bright patches run along them. */
export const FIELD_VERTEX = `
uniform mat3 uSpin;
uniform vec2 uSize;
uniform float uHalf, uTime, uGlow, uPoint;
uniform vec4 uQuake;
out vec3 vTint;
const float PI = 3.14159265;
void main() {
  int along = gl_VertexID % 260, line = gl_VertexID / 260;
  float shell = float(line % 4), turn = float(line / 4);
  float reach = 0.62 + shell * 0.32;
  // A loop of a magnet's field follows r = L sin² of the angle from its pole.
  float low = asin(sqrt(0.36 / reach));
  float t = (float(along) + 0.5) / 260.0, a = mix(low, PI - low, t), r = reach * sin(a) * sin(a);
  // Twisted, which is what stores up the power for its outbursts.
  float round = (turn + 0.5 * mod(shell, 2.0)) / 14.0 * 2.0 * PI + 0.75 * (t - 0.5);
  vec3 p = r * vec3(sin(a) * cos(round), cos(a), sin(a) * sin(round));
  vec3 v = p * uSpin;
  float away = 3.6 - v.z;
  gl_Position = vec4(v.xy * 2.66 / away * uHalf / uSize * 2.0, 0.0, 1.0);
  gl_PointSize = max(1.5, uPoint * 3.4 * 3.6 / away);
  // Those behind the star are hidden by it.
  vec3 ray = normalize(vec3(v.xy, v.z - 3.6));
  float hidden = length(cross(ray, vec3(0.0, 0.0, 3.6))) < 0.36 && v.z < 0.0 ? 0.0 : 1.0;
  float run = pow(0.5 + 0.5 * sin(t * 9.0 - uTime * 1.1 + float(line) * 2.4), 6.0);
  float stir = uQuake.w * exp(-pow(distance(normalize(p), uQuake.xyz) / 0.6, 2.0));
  vec3 tint = mix(vec3(0.3, 0.42, 1.0), vec3(0.78, 0.4, 1.0), shell / 3.0);
  vTint = (tint * (0.2 + 0.75 * run) + vec3(1.0, 0.8, 0.95) * stir * 0.7) * (0.55 + 0.45 * smoothstep(-1.4, 1.4, v.z)) * hidden * uGlow * 0.4;
}`;

/** A blazing middle, gas falling in, the faint galaxy round it, and one long jet with knots. The jet on the far side is too dim to see, as in photos. */
export const QUASAR = `${HEAD}
vec4 look(vec3 o, vec3 d) {
  vec3 sum = behind(d);
  float near = -dot(o, d), q = length(o + d * near), left = 1.0;
  // The galaxy it sits in.
  sum += vec3(0.42, 0.33, 0.26) * 0.045 / (q * q * 2.2 + 0.1) * exp(-q * 1.7);
  float across;
  vec3 way = vec3(0.0, 1.0, 0.0);
  vec2 jet = toLine(o, d, way, across);
  vec3 light = vec3(0.0);
  if (jet.y > 0.0) {
    float s = jet.y, w = 0.012 + 0.028 * s;
    float bend = 0.02 * sin(s * 7.0 - uTime * 0.25);
    float x = abs(jet.x + bend * step(0.001, jet.x));
    float knots = 0.0;
    for (int k = 0; k < 5; k++) { float f = fract(float(k) / 5.0 + uTime * 0.012), c = 0.3 + 1.2 * f; knots += exp(-pow((s - c) / 0.05, 2.0)) * sin(f * PI) * (0.7 + 0.5 * sin(float(k) * 4.0)); }
    float n = cloud(vec2(s * 0.4 - uTime * 0.02, 0.2 + x), 0.5);
    float shine = exp(-pow(x / w, 2.0)) * smoothstep(1.62, 1.1, s);
    light = (mix(vec3(0.6, 0.78, 1.0), vec3(0.75, 0.35, 1.0), clamp(s / 1.4, 0.0, 1.0)) * (0.55 + 0.7 * n + 1.7 * knots) * shine
      + vec3(0.25, 0.22, 0.75) * exp(-pow(x / (w * 3.0), 2.0)) * (0.16 + 0.16 * knots) * smoothstep(1.62, 0.9, s)) * smoothstep(0.03, 0.16, s);
  }
  float t = -o.y / d.y;
  vec3 gas = vec3(0.0);
  if (t > 0.0) {
    vec3 at = o + d * t;
    float r = length(at.xz), a = atan(at.z, at.x) / (2.0 * PI);
    if (r < 0.95) {
      float n = 0.0;
      for (int k = 0; k < 2; k++) { float c = uTime * 0.05 + float(k) * 0.5, f = fract(c); n += (1.0 - abs(2.0 * f - 1.0)) * cloud(vec2(a - 0.045 * (f - 0.5) / pow(r + 0.06, 1.5) + floor(c) * 0.37 + float(k) * 0.5, log(r + 0.04) * 0.5 + float(k) * 0.3), 0.0); }
      float thick = smoothstep(0.36, 0.66, n) * smoothstep(0.95, 0.45, r);
      vec3 hot = mix(vec3(1.0, 0.42, 0.14), vec3(0.85, 0.92, 1.0), exp(-r * 5.5));
      gas = hot * (0.12 + 1.3 * thick) * (0.05 / (r * r + 0.045)) * smoothstep(0.95, 0.6, r);
      left = 1.0 - 0.75 * thick;
    }
  }
  // The far side of the jet's foot is behind the gas, the near side in front.
  sum = sum * left + gas + light;
  sum += vec3(0.86, 0.92, 1.0) * (0.012 / (q * q + 0.0016) + 0.05 / (q + 0.14) * exp(-q * 2.4));
  return vec4(sum * uGlow, left);
}`;

/** A small, smooth, white-hot ball. A thin sky of hydrogen covers it, so it has no spots or storms. The bright star it circles shines behind. */
export const DWARF = `${HEAD}
uniform vec3 uPartner;
vec4 look(vec3 o, vec3 d) {
  vec3 sum = behind(d);
  float left = 1.0;
  float near = -dot(o, d), q = length(o + d * near), b = near * near - dot(o, o) + 0.72 * 0.72;
  vec3 to = uPartner - o;
  float far = length(cross(d, to));
  vec3 partner = vec3(0.82, 0.9, 1.0) * (0.014 / (far * far + 0.003) + 0.07 / (far + 0.12) * exp(-far * 3.0));
  bool front = dot(uPartner, d) < 0.0;
  if (b > 0.0) {
    vec3 s = normalize(o + d * (near - sqrt(b)));
    float face = max(-dot(s, d), 0.0);
    float lit = max(dot(s, normalize(uPartner)), 0.0);
    // Darker toward the edge, as every star is, and the faintest slow shimmer.
    float n = around(normalize(s + 0.04 * vec3(sin(uTime * 0.05), cos(uTime * 0.04), 0.0)), 0.5, 1.5);
    vec3 skin = mix(vec3(0.04, 0.2, 0.95), vec3(0.8, 1.0, 1.45), pow(face, 0.9)) * (0.55 + 1.35 * face) * (0.72 + 0.56 * n) + vec3(0.1, 0.13, 0.17) * lit;
    float cover = smoothstep(0.0, 2.6 / uHalf, b);
    sum = mix(sum + partner + vec3(0.3, 0.52, 1.0) * 1.2, skin, cover);
    left = 1.0 - cover;
    if (front) sum += partner;
  } else {
    float h = q - 0.72;
    sum += partner + vec3(0.3, 0.52, 1.0) * (exp(-h * 30.0) * 0.9 + exp(-h * 9.0) * 0.3);
  }
  return vec4(sum * uGlow, left);
}`;

/** The two clouds it threw off in the 1840s, hollow and lumpy, a ragged skirt between them, and the stars hidden in the middle. */
export const ETA = `${HEAD}
vec4 look(vec3 o, vec3 d) {
  float near = -dot(o, d), q = length(o + d * near), left = 1.0;
  vec3 sum = vec3(0.0);
  float b = near * near - dot(o, o) + 1.44;
  if (b > 0.0) {
    float reach = sqrt(b), step_ = 2.0 * reach / 40.0;
    float t = near - reach + step_ * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    for (int i = 0; i < 40; i++, t += step_) {
      vec3 p = o + d * t;
      vec3 c = p - vec3(0.0, p.y > 0.0 ? 0.53 : -0.53, 0.0);
      float r = length(c);
      vec3 s = c / (r + 1e-4);
      float thick = 0.0, n = 0.5;
      if (r > 0.3 && r < 0.64) {
        vec3 w = abs(s); w = w * w; w /= w.x + w.y + w.z;
        float up = p.y > 0.0 ? 0.0 : 0.37;
        n = cloud(s.yz * 0.27 + up, 0.0) * w.x + cloud(s.zx * 0.27 + up, 0.0) * w.y + cloud(s.xy * 0.27 + up, 0.0) * w.z;
        // Lumps stand out of it like a cauliflower's.
        float wall = 0.43 + 0.17 * (n - 0.42);
        thick = exp(-pow((r - wall) / 0.045, 2.0)) * (0.45 + 1.5 * smoothstep(0.4, 0.62, n));
      }
      float flat_ = length(p.xz);
      if (abs(p.y) < 0.09 && flat_ < 1.0) {
        float a = atan(p.z, p.x) / (2.0 * PI), rays = cloud(vec2(a * 2.0, flat_ * 0.12), 0.0);
        thick += smoothstep(0.5, 0.66, rays) * exp(-pow(p.y / 0.03, 2.0)) * smoothstep(1.0, 0.5, flat_) * 0.5;
      }
      if (thick > 0.01) {
        float away = dot(p, p);
        // Lit from the stars in the middle.
        vec3 lit = mix(vec3(0.5, 0.1, 0.06), vec3(1.0, 0.62, 0.42), smoothstep(0.42, 0.62, n)) * (0.4 / (away + 0.2)) + vec3(0.1, 0.03, 0.07);
        float a = 1.0 - exp(-thick * step_ * 7.5);
        sum += left * a * lit * (0.12 + 2.1 * n * n);
        left *= 1.0 - a;
        if (left < 0.02) break;
      }
    }
  }
  // Older, redder gas farther out.
  sum += left * (behind(d) + vec3(0.5, 0.13, 0.05) * smoothstep(0.5, 0.72, around(d, 0.5, 1.0)) * smoothstep(1.9, 1.1, q) * smoothstep(0.6, 1.1, q) * 0.5);
  sum += vec3(1.0, 0.86, 0.66) * (0.008 / (q * q + 0.0025) + 0.05 / (q + 0.12) * exp(-q * 2.5)) * (0.35 + 0.65 * left);
  return vec4(sum * uGlow * 1.25, left);
}`;

/** The stars behind, in their real places. */
export const SKY_VERTEX = `
in vec4 aStar;
in vec3 aTint;
out vec3 vTint;
uniform mat3 uSpin;
uniform vec2 uSize;
uniform float uHalf, uPoint;
void main() {
  vec3 v = vec3(aStar.x, aStar.z, aStar.y) * uSpin;
  float light = pow(10.0, -0.33 * (aStar.w - 3.2)) * 0.5;
  bool seen = v.z < -0.05 && light > 0.05;
  gl_Position = seen ? vec4(v.xy / -v.z * 2.66 * uHalf / uSize * 2.0, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = uPoint * (3.2 + min(log(1.0 + light), 3.0) * 1.5);
  vTint = aTint * min(1.0, sqrt(light) * 0.8);
}`;
