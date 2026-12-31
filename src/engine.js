import { instruments } from './instruments.js'
import { focus, measureSites } from './sites.js'
import { info } from './dentition.js'
import {
  WebGLRenderer,
  Data3DTexture,
  LinearFilter,
  RGBFormat,
  RGBAFormat,
  RedFormat,
  PlaneGeometry,
  RawShaderMaterial,
  OrthographicCamera,
  Scene,
  Mesh,
  GLSL3,
  NoBlending,
  Vector3,
} from 'three'
import source from './tooth.glsl?raw'
import effects from './effects.glsl?raw'
import { cutField } from './edit.js'
const fragment = source.replace('// EFFECTS', effects)
import { depth, loadVolumes } from './volume.js'

const vertex = `
in vec3 position;
out vec2 uv;
void main(){
  uv=position.xy*.5+.5;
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

function field(bytes, size, format) {
  const map = new Data3DTexture(bytes, ...size)
  map.format = format
  map.internalFormat = format === RGBFormat ? 'RGB8' : format === RedFormat ? 'R8' : 'RGBA8'
  map.minFilter = map.magFilter = LinearFilter
  map.unpackAlignment = 1
  map.needsUpdate = true
  return map
}
export async function engine(canvas, invalidate = () => {}) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    preserveDrawingBuffer: true,
    antialias: false,
  })
  let kit
  const gl = renderer.getContext()
  if (gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) < depth) throw Error('设备需支持 384 层三维纹理')
  renderer.autoClear = false
  let volumes = await loadVolumes()
  let sites = measureSites(volumes.full, 37)
  const cuts = cutField()
  let revision = cuts.revision
  const uniforms = {}
  const uniform = (key, ...values) => {
    const slot = (uniforms[key] ??= { value: null })
    slot.value = values.length === 1 ? values[0] : values
  }
  uniform('model', field(volumes.full, [260, 300, depth], RGBAFormat))
  uniform('bundles', field(volumes.bundles, [200, 256, 288], RGBFormat))
  uniform('edits', field(cuts.pixels, cuts.size, RedFormat))
  uniform('picking', 0)
  const scene = new Scene()
  const lens = new OrthographicCamera(-1, 1, 1, -1, 0, 80)
  const mat = new RawShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    glslVersion: GLSL3,
    uniforms,
    blending: NoBlending,
  })
  const tooth = new Mesh(new PlaneGeometry(2, 2), mat)
  tooth.frustumCulled = false
  tooth.name = 'Tooth · signed tissue volumes'
  scene.add(tooth)
  let current = 37
  async function swap(worn, code = 37) {
    const key = worn ? 'scan' : info(code).type
    if (current === key) {
      if (!worn && sites.profile.code !== code) sites = measureSites(volumes.full, code)
      return
    }
    const next = await loadVolumes(worn, key)
    for (const [name, bytes, size, format] of [
      ['model', next.full, [260, 300, depth], RGBAFormat],
      ['bundles', next.bundles, [200, 256, 288], RGBFormat],
    ]) {
      const old = uniforms[name].value
      if (!!volumes.half === !!next.half) {
        old.image.data = bytes
        old.needsUpdate = true
      } else {
        uniform(name, field(bytes, next.half ? size.map((x) => x / 2) : size, format))
        old.dispose()
      }
    }
    if (!worn) sites = measureSites(next.full, code)
    volumes = next
    current = key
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
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false)
    const c = camera(state, w, h)
    lens.left = -w / (2 * c.unit)
    lens.right = -lens.left
    lens.top = h / (2 * c.unit)
    lens.bottom = -lens.top
    lens.position.copy(c.center).addScaledVector(c.forward, 40)
    lens.up.copy(c.up)
    lens.lookAt(c.center)
    lens.updateProjectionMatrix()
    if (revision !== cuts.revision) {
      uniforms.edits.value.needsUpdate = true
      revision = cuts.revision
    }
    const profile = sites.profile
    uniform(
      'design',
      state.worn ? 1 : profile.sign,
      profile.scale,
      profile.eye,
      +(profile.type !== 37 && !state.worn),
    )
    uniform('archCut', ...profile.section)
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
    const site = focus(sites, fx)
    uniform(
      'casePlane',
      state.module
        ? fx.site === 2
          ? 3
          : sites.front && !fx.site && (fx.centered || fx.access || fx.decay)
            ? 2
            : fx.centered || fx.access || fx.decay
              ? 1
              : 0
        : 0,
      sites.base[0],
    )
    uniform('entry', ...site.point, site.radius)
    uniform('axis', ...site.normal, site.length)
    uniform('depthInfo', site.enamel, site.wall, site.cavity, fx.site || 0)
    uniform('apex', ...sites.apex)
    uniform('radii', ...profile.radii)
    uniform('pathology', fx.wear || 0, fx.apical || 0, fx.necrosis || 0, fx.gum || 0)
    uniform('disease', fx.decay || 0, fx.fracture || 0, fx.flare || 0, fx.manual || 0)
    uniform('treatment', fx.access || 0, fx.resin || 0, fx.endo || 0)
    uniform('work', ...(fx.cuts || [0, 0, 0]), fx.bond || 0)
    uniform('finishing', fx.cure || 0, fx.polish || 0, fx.chamber || 0, fx.crown || 0)
    uniform(
      'extras',
      state.action?.task?.tool === 'crown' ? 1 : fx.reduction || 0,
      fx.trial || 0,
      fx.calculus || 0,
    )
    uniform('cleaned', ...(fx.clean || [0, 0, 0, 0]))
    uniform('rinsed', ...(fx.rinse || [0, 0, 0, 0]))
    uniform('packedCanals', ...(fx.fill || [0, 0, 0, 0]))
    uniform('numPaths', sites.paths.length)
    for (const [name, k, d] of [
      ['pathX', 0, 0],
      ['pathZ', 0, 2],
      ['midX', 6, 0],
      ['midZ', 6, 2],
      ['endX', 12, 0],
      ['endZ', 12, 2],
      ['endY', 12, 1],
    ]) {
      uniform(name, ...[0, 1, 2, 3].map((i) => sites.paths[i]?.[k][d] ?? 0))
    }
    const opacity = state.opacity.slice(0, 4)
    if (fx.endo && fx.chamber === 1) opacity[3] = 1
    uniform('alpha', ...opacity)
    uniform(
      'fibers',
      ...(fx.necrosis ||
      (fx.chamber === 1 && fx.clean?.slice(0, sites.paths.length).every((x) => x === 1))
        ? [0, 0, 0]
        : state.opacity.slice(4, 7)),
    )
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
    renderer.clear()
    renderer.render(scene, lens)
    if (state.action) {
      kit ??= instruments(invalidate)
      kit.draw(renderer, lens, c, sites, state.action)
    }
    return c
  }
  function pick(x, y) {
    const px = Math.floor((x * canvas.width) / canvas.clientWidth)
    const py = canvas.height - 1 - Math.floor((y * canvas.height) / canvas.clientHeight)
    const data = new Uint8Array(4)
    renderer.setScissorTest(true)
    renderer.setScissor(px, py, 1, 1)
    uniform('picking', 1)
    renderer.clear()
    renderer.render(scene, lens)
    gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, data)
    renderer.setScissorTest(false)
    uniform('picking', 0)
    return data[3] ? Array.from(data.slice(0, 3), (v) => (v / 255 - 0.5) * 24) : null
  }
  return {
    render,
    swap,
    cuts,
    pick,
    get sites() {
      return sites
    },
    get data() {
      return volumes.full
    },
  }
}
