/** The few WebGL2 helpers the Moon and the sky share. */
export type Uniforms = Record<string, number | readonly number[] | Float32Array>;

export class Program {
  readonly handle: WebGLProgram;
  private readonly locations = new Map<string, WebGLUniformLocation | null>();
  private readonly types = new Map<string, number>();

  private readonly shaders: WebGLShader[];
  private checked = false;

  /** Only starts the compile. Asking for its result waits, so that is left until the first use and programs compile side by side. */
  constructor(private gl: WebGL2RenderingContext, vertex: string, fragment: string, attributes: string[] = []) {
    const program = gl.createProgram()!;
    this.shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, `#version 300 es\nprecision highp float;\n${source}`);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      return shader;
    });
    attributes.forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    this.handle = program;
  }

  private check() {
    const { gl, handle } = this;
    this.checked = true;
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error([gl.getProgramInfoLog(handle), ...this.shaders.map((s) => gl.getShaderInfoLog(s))].filter(Boolean).join('\n') || 'Shader failed');
    }
    for (let i = 0; i < gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS); i += 1) {
      const { name, type } = gl.getActiveUniform(handle, i)!;
      this.types.set(name.replace('[0]', ''), type);
    }
  }

  use(uniforms: Uniforms = {}) {
    const { gl } = this;
    if (!this.checked) this.check();
    gl.useProgram(this.handle);
    for (const [name, value] of Object.entries(uniforms)) {
      const type = this.types.get(name);
      if (type == null) continue;
      if (!this.locations.has(name)) this.locations.set(name, gl.getUniformLocation(this.handle, name));
      const at = this.locations.get(name)!;
      if (typeof value === 'number') {
        if (type === gl.FLOAT) gl.uniform1f(at, value);
        else gl.uniform1i(at, value);
      } else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, value);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, value);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(at, value);
      else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(at, false, value);
      else gl.uniform1fv(at, value);
    }
  }
}

/** Loads an image as a texture. Until it arrives the texture is one transparent pixel. */
export function loadTexture(gl: WebGL2RenderingContext, url: string, onLoad: () => void, { maxWidth = 4096, mipmaps = true } = {}): WebGLTexture {
  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  // Decoding as a bitmap happens off the main thread, so a large map does not freeze the app.
  void fetch(url).then((response) => response.blob()).then(createImageBitmap).then((image) => {
    if (gl.isContextLost()) return;
    let source: TexImageSource = image;
    const limit = Math.min(maxWidth, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    if (image.width > limit) {
      source = document.createElement('canvas');
      source.width = limit;
      source.height = Math.round(image.height * limit / image.width);
      source.getContext('2d')!.drawImage(image, 0, 0, source.width, source.height);
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mipmaps) {
      gl.generateMipmap(gl.TEXTURE_2D);
      const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    image.close();
    onLoad();
  }).catch(() => { /* Everything else still draws without this picture. */ });
  return texture;
}

export function bindTexture(gl: WebGL2RenderingContext, unit: number, texture: WebGLTexture) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
}

export type Vec3 = [number, number, number];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / (Math.hypot(...a) || 1));
/** Three row vectors as the column-major array WebGL expects. */
export const fromRows = (x: Vec3, y: Vec3, z: Vec3) => [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
