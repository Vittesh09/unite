/** A real sphere, solved per pixel, wrapped in the surface map from the project's 3D Moon model. */
export const MOON_GLSL = `
uniform sampler2D uMap;
uniform mat3 uViewToMoon;
uniform vec3 uSun;
const float PI = 3.14159265;

vec4 moon(vec2 p, float pixel) {
  float r2 = dot(p, p);
  float edge = 1.0 - smoothstep(1.0 - pixel, 1.0 + pixel * 0.5, sqrt(r2));
  if (edge <= 0.0) return vec4(0.0);
  vec3 normal = vec3(p, sqrt(max(1.0 - r2, 0.0002)));
  vec3 s = uViewToMoon * normal;
  float lon = atan(s.y, s.x) / (2.0 * PI);
  vec2 uv = vec2(lon + 0.5, 0.5 - asin(clamp(s.z, -1.0, 1.0)) / PI);
  // The map wraps behind the far side; measure detail where the coordinate is continuous.
  vec2 seam = vec2(fract(lon + 1.0), uv.y);
  vec2 dx = dFdx(uv), dy = dFdy(uv), sx = dFdx(seam), sy = dFdy(seam);
  if (dot(sx, sx) < dot(dx, dx)) dx = sx;
  if (dot(sy, sy) < dot(dy, dy)) dy = sy;
  vec3 ground = textureGrad(uMap, uv, dx, dy).rgb;
  // Lunar soil scatters light straight back, which is why a full Moon looks flat to its edge.
  float sun = dot(normal, uSun);
  float lit = max(sun, 0.0);
  float light = 2.0 * lit / (lit + normal.z + 0.02);
  float earthshine = 0.035 * (0.5 - 0.5 * uSun.z);
  vec3 color = pow(ground, vec3(1.25)) * (1.5 * pow(min(light, 1.25), 0.75) + vec3(0.7, 0.85, 1.1) * earthshine);
  return vec4(color, 1.0) * edge;
}`;
