/** Shaders for the planets that drift by on the welcome pages: finer ground than in Explore, one light from the side, and a real night. */
export const PLANET_VERTEX = `
out vec2 vAt;
uniform float uReach;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vAt = corner * uReach;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

/** uKind: 0 Mars, 1 Jupiter, 4 Saturn, 5 Neptune. Seen from far off, so the view is flat. */
export const PLANET_FRAGMENT = `
in vec2 vAt;
out vec4 color;
uniform int uKind;
uniform float uPixel, uDim;
uniform vec2 uCell;
uniform mat3 uSpin;
uniform vec3 uAir, uSun;
uniform sampler2D uAtlas;
const float PI = 3.14159265;
const vec3 WEIGH = vec3(0.3, 0.6, 0.1);

float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return 0.5 * noise3(p) + 0.27 * noise3(p * 2.1 + 7.0) + 0.14 * noise3(p * 4.3 + 3.0) + 0.09 * noise3(p * 8.9); }
vec3 picture(vec2 at) { return textureLod(uAtlas, (uCell + at + 0.5) / vec2(4.0, 2.0), 0.0).rgb; }

vec3 photo(vec3 s) {
  // The pictures show one side, so the far side repeats it, and their dark edges are left out.
  float fold = asin(sin(atan(s.x, s.z))) * 0.74, lat = asin(clamp(s.y, -1.0, 1.0)) * 0.8;
  return picture(vec2(cos(lat) * sin(fold), -sin(lat)) * 0.485);
}

vec3 ground(vec3 s) {
  if (uKind == 4) {
    // Many soft bands, no two of the same width.
    float y = asin(clamp(s.y, -1.0, 1.0)) * 0.95 + 0.006 * (fbm(vec3(s.x * 5.0, s.y * 26.0, s.z * 5.0)) - 0.5);
    float band = 0.5 * noise3(vec3(y * 9.0, 1.7, 0.0)) + 0.32 * noise3(vec3(y * 23.0, 5.1, 0.0)) + 0.18 * noise3(vec3(y * 61.0, 9.4, 0.0));
    vec3 c = mix(vec3(0.70, 0.55, 0.36), vec3(0.98, 0.87, 0.66), smoothstep(0.2, 0.75, band));
    c = mix(c, vec3(0.96, 0.90, 0.76), 0.6 * exp(-pow(y * 5.5, 2.0)));
    return mix(c, vec3(0.55, 0.52, 0.45), smoothstep(0.85, 1.35, abs(y)) * 0.75);
  }
  if (uKind == 1) {
    // A map of one side, mirrored on the far one, with finer eddies than it can hold, pulled out along the wind.
    vec2 at = vec2(asin(clamp(sin(atan(s.x, s.z)), -1.0, 1.0)), -asin(clamp(s.y, -1.0, 1.0))) / PI;
    vec2 eddy = vec2(noise3(vec3(s.x * 26.0, s.y * 62.0, s.z * 26.0)), noise3(vec3(s.x * 26.0 + 9.0, s.y * 62.0, s.z * 26.0))) - 0.5;
    vec3 c = picture((at + eddy * vec2(0.006, 0.0026)) * 0.99);
    c = mix(vec3(dot(c, WEIGH)), c, 1.12);
    return pow(max(c, 0.0), vec3(1.22)) * 1.12 * (0.94 + 0.12 * noise3(vec3(s.x * 40.0, s.y * 120.0, s.z * 40.0)));
  }
  vec3 c = photo(s);
  if (uKind == 0) {
    c = pow(c, vec3(1.18)) * 1.12 * (0.86 + 0.3 * fbm(s * 9.0) * (0.7 + 0.6 * noise3(s * 48.0)));
    return mix(c, vec3(0.93, 0.88, 0.84), 0.85 * smoothstep(0.93, 0.98, abs(s.y) + 0.05 * (fbm(s * 8.0) - 0.5)));
  }
  float y = s.y + 0.03 * (fbm(s * vec3(3.0, 9.0, 3.0)) - 0.5);
  float band = noise3(vec3(y * 7.0, 2.0, 0.0)) * 0.6 + noise3(vec3(y * 19.0, 6.0, 0.0)) * 0.4;
  return pow(c, vec3(1.45)) * vec3(0.92, 1.08, 1.14) * (0.8 + 0.36 * band);
}

void main() {
  float far = length(vAt), past = max(far - 1.0, 0.0);
  vec2 out2 = vAt / max(far, 1e-4);
  // A little lit air just past the edge, on the day side only.
  vec4 result = vec4(uAir * exp(-past * 16.0) * smoothstep(0.96, 1.0, far) * 0.75 * smoothstep(-0.25, 0.8, dot(out2, normalize(uSun.xy))), 0.0);
  float depth = -1e6;

  if (far < 1.0 + uPixel) {
    vec3 hit = vec3(vAt, sqrt(max(1.0 - far * far, 0.0)));
    hit = normalize(hit);
    vec3 s = uSpin * hit, c = ground(s), n = hit;
    if (uKind == 0) {
      // Hills and valleys, from how light and dark the ground is. They show most where the Sun is low.
      float e = 0.012, g = dot(c, WEIGH);
      vec3 right = normalize(cross(vec3(0.0, 1.0, 0.001), hit)), up = cross(hit, right);
      float gx = dot(ground(normalize(uSpin * (hit + right * e))), WEIGH), gy = dot(ground(normalize(uSpin * (hit + up * e))), WEIGH);
      n = normalize(hit - (right * (gx - g) + up * (gy - g)) / e * 0.04 * smoothstep(0.1, 0.5, hit.z));
    }
    float low = dot(hit, uSun);
    float day = pow(smoothstep(-0.1, 1.05, dot(n, uSun)), 0.85) * smoothstep(-0.16, 0.1, low);
    // Gas grows darker towards its edge, rock hardly does.
    if (uKind != 0) day *= mix(0.42, 1.0, pow(max(hit.z, 0.0), 0.45));
    if (uKind == 4) {
      // The rings throw their shadow on the globe.
      vec3 l = uSpin * uSun;
      float k = -s.y / l.y;
      if (k > 0.0) {
        float r = length((s + l * k).xz);
        day *= 1.0 - 0.72 * smoothstep(1.2, 1.55, r) * (1.0 - smoothstep(2.24, 2.3, r)) * (1.0 - 0.8 * smoothstep(0.05, 0.02, abs(r - 1.99)));
      }
    }
    vec3 dusk = mix(vec3(1.0), vec3(1.0, 0.72, 0.5), smoothstep(0.35, -0.05, low) * 0.6);
    c *= 0.01 + 1.48 * day * dusk;
    c /= 1.0 + 0.22 * dot(c, vec3(0.33));
    c += uAir * pow(1.0 - max(hit.z, 0.0), 3.0) * day * 0.9;
    result = mix(result, vec4(c, 1.0), 1.0 - smoothstep(1.0 - uPixel, 1.0 + uPixel, far));
    depth = hit.z;
  }

  if (uKind == 4) {
    // Where the line of sight meets the plane of the rings.
    vec3 o = uSpin * vec3(vAt, 0.0), d = uSpin * vec3(0.0, 0.0, 1.0);
    float u = -o.y / d.y;
    vec3 q = o + d * u;
    float r = length(q.xz), wide = fwidth(r), soft = wide + 0.004;
    float band = smoothstep(1.24 - soft, 1.24 + soft, r) * (1.0 - smoothstep(2.27 - soft, 2.27 + soft, r));
    if (band > 0.0) {
      // A dark inner veil, a bright broad ring, the wide gap, and an outer ring with a thin gap of its own.
      float blur = clamp(wide * 60.0, 0.0, 1.0);
      float fine = 0.72 + 0.3 * noise3(vec3(r * 22.0, 0.0, 0.0)) + mix(0.28, 0.14, blur) * noise3(vec3(r * 75.0, 3.0, 0.0)) + mix(0.2, 0.1, blur) * noise3(vec3(r * 190.0, 7.0, 0.0));
      float tone = mix(0.12, 0.9, smoothstep(1.49, 1.56, r)) * mix(1.0, 0.72, smoothstep(1.94, 2.04, r)) * fine;
      float gap = (1.0 - 0.96 * smoothstep(0.045, 0.028, abs(r - 1.985))) * (1.0 - 0.6 * smoothstep(0.012, 0.004, abs(r - 2.214)));
      vec3 l = uSpin * uSun;
      float back = dot(q, l), off = length(q - l * back);
      float light = back < 0.0 ? smoothstep(0.9, 1.08, off) : 1.0;
      float alpha = band * gap * clamp(tone, 0.0, 0.95);
      vec4 ring = vec4(mix(vec3(0.78, 0.68, 0.54), vec3(0.98, 0.90, 0.76), smoothstep(0.4, 1.0, tone)) * (0.03 + 0.85 * light) * (0.35 + 0.65 * tone), 1.0) * alpha;
      result = u > depth ? ring + result * (1.0 - ring.a) : result + ring * (1.0 - result.a);
    }
  }
  color = vec4(result.rgb * uDim, result.a);
}`;
