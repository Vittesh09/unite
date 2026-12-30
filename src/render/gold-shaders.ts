/** The gold piece of Unite Pro: a turned metal disc, gold or silver, with the sky raised on one side and the Unite sign on the other. */
export const FULL_VERTEX = `in vec2 aAt; out vec2 vAt; void main() { vAt = aAt; gl_Position = vec4(aAt, 0.0, 1.0); }`;

/** Softens flat drawings into raised metal, one direction at a time. Red is lines, green stars, blue the faint ones. */
export const RELIEF_FRAGMENT = `
in vec2 vAt; out vec4 color;
uniform sampler2D uFrom; uniform vec2 uStep; uniform float uLast, uLine, uScale;
float bell(float x, float s) { return exp(-0.5 * x * x / (s * s)); }
void main() {
  vec2 uv = vAt * 0.5 + 0.5; vec4 sum = vec4(0.0), all = vec4(0.0);
  for (int i = -20; i <= 20; i++) {
    float x = float(i); vec4 c = texture(uFrom, uv + uStep * x);
    vec4 w = vec4(bell(x, uLine), bell(x, 2.6), bell(x, 6.5), bell(x, 1.0));
    sum += w * (uLast > 0.5 ? c : c.rggb); all += w;
  }
  sum /= all;
  if (uLast < 0.5) { color = sum; return; }
  float line = uLine > 3.0 ? 21.0 : 5.0;
  color = vec4((sum.r * line + sum.g * 5.0 + sum.b * 9.0 + sum.a * 1.6) * uScale, clamp(sum.r * 1.5 + sum.g * 1.6 + sum.a * 0.5, 0.0, 1.0), 0.0, 1.0);
}`;

export const GOLD_FRAGMENT = `
in vec2 vAt; out vec4 color;
uniform sampler2D uFront, uBack; uniform vec2 uTurn; uniform float uPixel, uSweep, uSize, uSilver; uniform vec3 uGlint[3];
const float THICK = 0.05; const float ZOOM = 1.14; const float EYE = 6.0;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rings(float r) { float i = floor(r), f = fract(r); return mix(hash(vec2(i, 1.0)), hash(vec2(i + 1.0, 1.0)), f * f * (3.0 - 2.0 * f)) - 0.5; }
float lamp(vec3 d, vec3 to, vec2 size, float soft) {
  float z = dot(d, to); if (z <= 0.02) return 0.0;
  vec3 x = normalize(vec3(to.z, 0.0, -to.x)), y = cross(to, x);
  vec2 q = abs(vec2(dot(d, x), dot(d, y)) / z) - size;
  return smoothstep(soft, -soft, max(q.x, q.y));
}
// A dark studio: a wide lamp above, a tall one at the left, a thin cool one at the right. Rougher metal sees them softer.
vec3 room(vec3 d, float rough) {
  vec3 l = vec3(0.022, 0.022, 0.026) + vec3(0.12, 0.105, 0.085) * smoothstep(-0.2, 1.0, d.y);
  l += vec3(1.0, 0.96, 0.9) * 2.5 * lamp(d, normalize(vec3(-0.35 + uSweep, 0.95, 0.75)), vec2(0.75, 0.32), 0.12 + rough * 1.5);
  l += vec3(1.0, 0.92, 0.82) * 1.3 * lamp(d, normalize(vec3(-1.0, 0.05, 0.42)), vec2(0.16, 0.9), 0.06 + rough);
  l += vec3(0.82, 0.89, 1.0) * 0.9 * lamp(d, normalize(vec3(0.95, -0.5, 0.5)), vec2(0.1, 0.7), 0.05 + rough * 0.8);
  return l + vec3(1.0, 0.88, 0.74) * 0.13 * smoothstep(0.55, 1.0, d.z);
}
void main() {
  float ca = cos(uTurn.x), sa = sin(uTurn.x), cb = cos(uTurn.y), sb = sin(uTurn.y);
  mat3 M = mat3(1.0, 0.0, 0.0, 0.0, ca, sa, 0.0, -sa, ca) * mat3(cb, 0.0, -sb, 0.0, 1.0, 0.0, sb, 0.0, cb);
  mat3 B = transpose(M); vec3 sum = vec3(0.0); float cover = 0.0;
  for (int s = 0; s < 4; s++) {
    vec2 q = (vAt + (vec2(s % 2, s / 2) - 0.5) * 0.5 * uPixel) * ZOOM;
    vec3 ray = normalize(vec3(q, -EYE)), a = B * vec3(0.0, 0.0, EYE), b = B * ray;
    float face = sign(a.z); vec3 p = a + b * ((face * THICK - a.z) / b.z); float r = length(p.xy);
    vec3 n, f0; float rough, shade = 1.0, field = 0.0;
    if (r < 1.0) {
      vec2 at = vec2(p.x * face, p.y), uv = at * 0.5 + 0.5, out_ = at / max(r, 0.001); vec2 e = vec2(1.0 / uSize, 0.0);
      #define RELIEF(o) (face > 0.0 ? texture(uFront, uv + (o)) : texture(uBack, uv + (o)))
      vec4 h = RELIEF(vec2(0.0));
      vec2 slope = vec2(RELIEF(e.xy).r - RELIEF(-e.xy).r, RELIEF(e.yx).r - RELIEF(-e.yx).r) * 0.5 * 1.25;
      float hollow = max(0.0, (face > 0.0 ? textureLod(uFront, uv, 4.5) : textureLod(uBack, uv, 4.5)).r - h.r);
      // The raised rim, its bevels and one thin bead inside it.
      float up = clamp((r - 0.885) / 0.034, 0.0, 1.0), down = clamp((r - 0.968) / 0.032, 0.0, 1.0), bead = (r - 0.862) / 0.0045;
      slope += out_ * (3.2 * up * (1.0 - up) - 1.3 * down * down - bead * exp(-0.5 * bead * bead) * 0.55);
      float rim = smoothstep(0.885, 0.9, r), raised = max(max(h.g, rim), exp(-0.5 * bead * bead));
      field = 1.0 - raised;
      slope -= out_ * rings(r * 330.0) * 0.07 * field;
      vec3 nn = normalize(vec3(-slope, 1.0)); n = vec3(nn.x * face, nn.y, nn.z * face);
      shade = 1.0 / (1.0 + hollow * 0.4) * (1.0 - 0.45 * smoothstep(0.80, 0.89, r) * (1.0 - rim));
      rough = mix(0.17, 0.26, field); f0 = mix(mix(vec3(1.0, 0.79, 0.47), vec3(0.50, 0.325, 0.145), field), mix(vec3(0.90, 0.95, 1.04), vec3(0.355, 0.375, 0.42), field), uSilver);
    } else {
      float A = dot(b.xy, b.xy), H = dot(a.xy, b.xy), D = H * H - A * (dot(a.xy, a.xy) - 1.0); if (D < 0.0) continue;
      p = a + b * ((-H - sqrt(D)) / A); if (abs(p.z) > THICK) continue;
      float reed = sin(atan(p.y, p.x) * 160.0);
      n = normalize(vec3(p.xy + vec2(-p.y, p.x) * reed * 0.35, 0.0)); rough = 0.14; f0 = mix(vec3(0.9, 0.66, 0.36), vec3(0.74, 0.78, 0.86), uSilver); shade = 0.55 + 0.2 * reed;
    }
    vec3 N = M * n, acc = vec3(0.0);
    // Turned rings scatter light across themselves, which draws the bright fans of a spun disc.
    vec3 across = M * vec3(p.xy / max(length(p.xy), 0.001), 0.0); across = normalize(across - N * dot(across, N));
    for (int k = -2; k <= 2; k++) acc += room(reflect(ray, normalize(N + across * float(k) * 0.17 * field)), rough) * (k == 0 ? 0.3 : abs(k) == 1 ? 0.22 : 0.13);
    vec3 F = f0 + (1.0 - f0) * pow(1.0 - max(dot(N, -ray), 0.0), 5.0);
    sum += acc * F * shade; cover += 1.0;
  }
  vec3 c = sum / max(cover, 1.0) * 1.15; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  float alpha = cover / 4.0; vec3 shine = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    if (uGlint[i].z <= 0.0) continue;
    vec3 at = M * vec3(uGlint[i].xy, THICK); vec2 d = abs(vAt * ZOOM - at.xy * EYE / (EYE - at.z)); float k = uGlint[i].z;
    float arm = exp(-d.x * 11.0 / k) * exp(-d.y * 260.0) + exp(-d.y * 11.0 / k) * exp(-d.x * 260.0);
    shine += mix(vec3(1.0, 0.95, 0.86), vec3(0.93, 0.97, 1.0), uSilver) * k * (arm + 0.55 * exp(-dot(d, d) * 2600.0));
  }
  color = vec4(c * alpha + shine, min(1.0, alpha + max(shine.r, 0.0)));
}`;
