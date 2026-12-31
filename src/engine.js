import { Vector3 } from 'three'
import source from './tooth.glsl?raw'
import effects from './effects.glsl?raw'
import { cutField } from './edit.js'
const fragment = source.replace('// EFFECTS', effects)
import { depth, loadVolumes } from './volume.js'

const vertex = `#version 300 es
out vec2 uv;
void main(){
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`
const vec = (...a) => new Vector3(...a)
export function camera({ yaw, pitch, zoom, pan, explode, worn }, width, height) {
  const forward = vec(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  )
  const right = vec(Math.cos(yaw), 0, -Math.sin(yaw))
  const up = vec().crossVectors(forward, right)
  const compact = explode > 0 && width / height < 1.25
  const unit =
    Math.min(
      height / ((worn ? 22.8 : 21.35) + explode * (compact ? 22 : 3)),
      width / (17 + explode * (compact ? 17 : 51)),
    ) * zoom
  const center = vec(0, worn ? 0.77 : 1.46, 0)
    .addScaledVector(right, -pan[0])
    .addScaledVector(up, pan[1])
  const project = (p) => {
    const v = vec(...p).sub(center)
    return [width / 2 + v.dot(right) * unit, height / 2 - v.dot(up) * unit]
  }
  const ray = (x, y) => [
    center
      .clone()
      .addScaledVector(right, (x - width / 2) / unit)
      .addScaledVector(up, (height / 2 - y) / unit)
      .addScaledVector(forward, 35),
    forward.clone().negate(),
  ]
  return { compact, forward, right, up, unit, center, project, ray }
}

export async function engine(canvas) {
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  })
  if (!gl || gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) < depth)
    throw Error('设备需支持 WebGL 2 和 384 层三维纹理')
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const locations = {}
  const uniform = (key, ...v) => {
    const location = (locations[key] ??= gl.getUniformLocation(program, key))
    gl['uniform' + v.length + 'f'](location, ...v)
  }
  let volumes = await loadVolumes()
  const texture = gl.createTexture()
  const target = gl.TEXTURE_3D
  gl.bindTexture(target, texture)
  for (const flag of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
    gl.texParameteri(target, flag, gl.CLAMP_TO_EDGE)
  for (const flag of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(target, flag, gl.LINEAR)
  gl.texImage3D(target, 0, gl.RGBA8, 260, 300, depth, 0, gl.RGBA, gl.UNSIGNED_BYTE, volumes.full)
  if (gl.getError() !== gl.NO_ERROR) throw Error('三维纹理载入失败，请检查显存')
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(target, gl.createTexture())
  for (const flag of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
    gl.texParameteri(target, flag, gl.CLAMP_TO_EDGE)
  for (const flag of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(target, flag, gl.LINEAR)
  gl.texImage3D(target, 0, gl.RGB8, 200, 256, 288, 0, gl.RGB, gl.UNSIGNED_BYTE, volumes.bundles)
  gl.uniform1i(gl.getUniformLocation(program, 'bundles'), 1)
  gl.activeTexture(gl.TEXTURE0)
  const cuts = cutField(gl, program)
  async function swap(worn) {
    volumes = await loadVolumes(worn)
    gl.texSubImage3D(target, 0, 0, 0, 0, 260, 300, 384, gl.RGBA, gl.UNSIGNED_BYTE, volumes.full)
    gl.activeTexture(gl.TEXTURE1)
    gl.texSubImage3D(target, 0, 0, 0, 0, 200, 256, 288, gl.RGB, gl.UNSIGNED_BYTE, volumes.bundles)
    gl.activeTexture(gl.TEXTURE0)
  }
  function render(state, fast = false, dprOverride = 0) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const ratio =
      dprOverride ||
      Math.min(
        fast ? 0.8 : Math.min(2, devicePixelRatio * 1.3),
        Math.sqrt((fast ? 350000 : 2500000) / (w * h)),
      )
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio)
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width
      canvas.height = height
    }
    gl.viewport(0, 0, width, height)
    const c = camera(state, w, h)
    uniform('studio', +!state.worn)
    uniform('eye', ...c.forward.toArray())
    uniform('right', ...c.right.toArray())
    uniform('up', ...c.up.toArray())
    uniform('center', ...c.center.toArray())
    uniform('span', w / c.unit, h / c.unit)
    uniform('split', state.explode)
    uniform('compact', +c.compact)
    uniform('plane', ...state.normal, state.cut)
    const fx = state.effect || {}
    uniform('disease', fx.decay || 0, fx.fracture || 0, fx.flare || 0, fx.manual || 0)
    uniform('treatment', fx.access || 0, fx.resin || 0, fx.endo || 0)
    const opacity = state.opacity.slice(0, 4)
    if (fx.endo > 1) opacity[3] = 1
    uniform('alpha', ...opacity)
    uniform('fibers', ...(fx.endo ? [0, 0, 0] : state.opacity.slice(4, 7)))
    uniform('unroof', +state.open)
    uniform('quick', +fast)
    uniform(
      'happy',
      +(
        !state.module &&
        state.face !== false &&
        !state.worn &&
        state.view === 'whole' &&
        state.opacity[0] > 0.5
      ),
    )
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return c
  }
  function pick(x, y) {
    const px = Math.floor((x * canvas.width) / canvas.clientWidth)
    const py = canvas.height - 1 - Math.floor((y * canvas.height) / canvas.clientHeight)
    const data = new Uint8Array(4)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(px, py, 1, 1)
    uniform('picking', 1)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, data)
    gl.disable(gl.SCISSOR_TEST)
    uniform('picking', 0)
    return data[3] ? Array.from(data.slice(0, 3), (v) => (v / 255 - 0.5) * 24) : null
  }
  return {
    render,
    swap,
    cuts,
    pick,
    get data() {
      return volumes.full
    },
  }
}
