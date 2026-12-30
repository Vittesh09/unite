/** Shared by the live views in Explore. */
export const SCREEN_VERTEX = `
out vec2 vAt;
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vAt = p; gl_Position = vec4(p, 0.0, 1.0); }`;

export const STAR_FRAGMENT = `
in vec3 vTint;
out vec4 color;
void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = dot(p, p); color = vec4(vTint * (exp(-d * 7.0) - 0.001) * step(d, 1.0) * 1.25, 1.0); }`;

/** Puts it on the screen with a soft glow, taken from smaller copies of the picture, and a little grain so that the dark has no steps in it. */
export const FINISH_FRAGMENT = `
precision highp sampler2D;
in vec2 vAt;
out vec4 color;
uniform sampler2D uPicture;
uniform vec2 uSize;
void main() {
  vec2 uv = vAt * 0.5 + 0.5;
  vec3 c = textureLod(uPicture, uv, 0.0).rgb, glow = vec3(0.0);
  for (int l = 2; l < 7; l++) {
    vec2 o = exp2(float(l)) * 0.6 / uSize;
    vec3 g = textureLod(uPicture, uv + o * vec2(1.0, 0.35), float(l)).rgb + textureLod(uPicture, uv + o * vec2(-0.35, 1.0), float(l)).rgb
      + textureLod(uPicture, uv - o * vec2(1.0, 0.35), float(l)).rgb + textureLod(uPicture, uv + o * vec2(0.35, -1.0), float(l)).rgb;
    g *= 0.25;
    glow += g * g * vec3(1.0, 0.86, 0.7);
  }
  c += (1.0 - c) * glow * 0.075;
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  color = vec4(c + grain / 200.0, 1.0);
}`;
