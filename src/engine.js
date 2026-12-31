import { instruments } from './instruments.js'
import { focus, measureSites } from './sites.js'
import { info } from './dentition.js'
import {
  WebGLRenderer,
  WebGLRenderTarget,
  DepthTexture,
  NearestFilter,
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
import inspect from './inspect.glsl?raw'
import effects from './effects.glsl?raw'
import { cutField } from './edit.js'
import { featureShader, instrumentID } from './features.js'
const fragment = source.replace('// EFFECTS', featureShader + '\n' + effects)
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
  let kit, activeInstrument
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
  // The color and the hit map come from the exact same ray. A hover only
  // redraws the inexpensive outline pass, never the volume or the pick pixel.
  const target = new WebGLRenderTarget(1, 1, {
    count: 2,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    generateMipmaps: false,
    depthTexture: new DepthTexture(1, 1),
  })
  const screen = new Scene()
  const display = {
    paint: { value: target.textures[0] },
    surface: { value: target.textures[1] },
    depthMap: { value: target.depthTexture },
    selected: { value: -1 },
    ratio: { value: 1 },
  }
  const quad = new Mesh(
    tooth.geometry,
    new RawShaderMaterial({
      vertexShader: vertex,
      fragmentShader: inspect,
      uniforms: display,
      glslVersion: GLSL3,
      blending: NoBlending,
    }),
  )
  quad.frustumCulled = false
  screen.add(quad)
  let cached = null
  canvas.addEventListener('webglcontextrestored', () => {
    cached = null
    invalidate()
  })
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
  function render(state, dprOverride = 0) {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    // Keep a stable pixel density and shading quality throughout a gesture.
    const ratio =
      dprOverride ||
      Math.min(2, Math.max(1.3, devicePixelRatio), Math.max(1, Math.sqrt(5500000 / (w * h))))
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio)
    if (canvas.width !== width || canvas.height !== height) {
      renderer.setSize(width, height, false)
      target.setSize(width, height)
      cached = null
    }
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
    uniform('cusp', sites.roof, sites.top, +!!fx.fragment)
    uniform('radii', ...profile.radii)
    uniform('pathology', fx.wear || 0, fx.apical || 0, fx.necrosis || 0, fx.gum || 0)
    uniform('disease', fx.decay || 0, fx.fracture || 0, fx.flare || 0, fx.manual || 0)
    uniform('treatment', fx.access || 0, fx.resin || 0, fx.endo || 0)
    uniform('work', ...(fx.cuts || [0, 0, 0]), fx.bond || 0)
    uniform('finishing', fx.cure || 0, fx.polish || 0, fx.chamber || 0, fx.crown || 0)
    uniform('extras', fx.reduction || 0, fx.trial || 0, fx.calculus || 0)
    uniform('luting', fx.cement || 0)
    uniform('details', fx.spray || 0, fx.primer || 0, fx.core || 0, fx.buff || 0)
    uniform('dried', ...(fx.dry || [0, 0, 0, 0]))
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
    // A deliberate layer choice can expose an interior structure without
    // altering the user's visibility or transparency settings.
    const reveal = state.module ? -1 : (state.reveal ?? -1)
    const levels = state.opacity.slice()
    const dim = (id, limit) => {
      levels[id] = Math.min(levels[id], limit)
    }
    if (levels[reveal] > 0 && state.explode < 0.42) {
      if (reveal === 1) {
        dim(0, 0.27)
        dim(2, 0.27)
      }
      if (reveal >= 3) for (const i of [0, 1, 2]) dim(i, reveal === 3 ? 0.24 : 0.13)
    }
    if (levels[reveal] > 0 && reveal >= 4) {
      dim(3, 0.23)
      for (let i = 4; i <= 6; i++) if (i !== reveal) dim(i, 0.22)
    }
    const opacity = levels.slice(0, 4)
    if (fx.endo && fx.chamber === 1) opacity[3] = 1
    uniform('alpha', ...opacity)
    const hideVessels =
      fx.chamber === 1 && fx.clean?.slice(0, sites.paths.length).every((x) => x === 1)
    uniform(
      'fibers',
      ...levels.slice(4, 7).map((a) => (hideVessels ? 0 : a * (1 - (fx.necrosis || 0)))),
    )
    uniform('unroof', +state.open)
    uniform(
      'happy',
      +(
        !state.module &&
        state.face !== false &&
        !state.worn &&
        state.view === 'whole' &&
        levels[0] > 0.5
      ),
    )
    const stamp = JSON.stringify([
      current,
      state.tooth,
      state.yaw,
      state.pitch,
      state.pan,
      state.zoom,
      levels,
      state.face,
      state.solo,
      state.view,
      state.cut,
      state.normal,
      state.open,
      state.explode,
      state.module,
      fx,
      revision,
    ])
    if (cached !== stamp) {
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene, lens)
      renderer.setRenderTarget(null)
      cached = stamp
    }
    display.selected.value = state.highlight === instrumentID ? -1 : (state.highlight ?? -1)
    display.ratio.value = ratio
    renderer.clear()
    renderer.render(screen, lens)
    activeInstrument = state.action?.automatic ? state.action : null
    if (state.action) {
      kit ??= instruments(invalidate)
      kit.draw(renderer, lens, c, sites, state.action, state.highlight === instrumentID)
    }
    return c
  }
  const sample = new Uint8Array(4)
  function identify(x, y) {
    const px = Math.floor((x * target.width) / canvas.clientWidth)
    const py = target.height - 1 - Math.floor((y * target.height) / canvas.clientHeight)
    if (!cached || px < 0 || py < 0 || px >= target.width || py >= target.height) return -1
    renderer.readRenderTargetPixels(target, px, py, 1, 1, sample, undefined, 1)
    if (activeInstrument) {
      const obstruction =
        sample[3] && !activeInstrument.overlay
          ? vec(...Array.from(sample.slice(0, 3), (v) => (v / 255 - 0.5) * 24))
          : null
      if (
        kit.hits(
          (2 * x) / canvas.clientWidth - 1,
          1 - (2 * y) / canvas.clientHeight,
          lens,
          obstruction,
        )
      )
        return instrumentID
    }
    return sample[3] - 1
  }
  // Snap projected teaching landmarks to the nearest pixel of the correct
  // tissue, e.g. the red vessel crossing in front of the pulp chamber.
  function locate(id, x, y, radius) {
    const scale = target.width / canvas.clientWidth
    const px = Math.floor(x * scale),
      py = target.height - 1 - Math.floor(y * scale)
    const r = Math.min(110, Math.ceil(radius * scale))
    const x0 = Math.max(px - r, 0),
      y0 = Math.max(py - r, 0)
    const w = Math.min(px + r + 1, target.width) - x0,
      h = Math.min(py + r + 1, target.height) - y0
    if (!cached || w < 1 || h < 1) return null
    const block = new Uint8Array(w * h * 4)
    renderer.readRenderTargetPixels(target, x0, y0, w, h, block, undefined, 1)
    let best = Infinity,
      point = null
    const code = id + 1
    for (let j = 1; j < h - 1; j++)
      for (let i = 1; i < w - 1; i++) {
        const k = (i + j * w) * 4 + 3
        if (block[k] !== code) continue
        const dx = x0 + i - px,
          dy = y0 + j - py
        let cost = dx * dx + dy * dy
        if (cost > best) continue
        for (const delta of [-4, 4, -4 * w, 4 * w]) {
          if (block[k + delta] !== code) cost += 36 * scale * scale
        }
        if (cost < best) {
          best = cost
          point = [(x0 + i + 0.5) / scale, (target.height - y0 - j - 0.5) / scale]
        }
      }
    return point
  }
  function pick(x, y) {
    const layer = identify(x, y)
    return layer >= 0 && layer < 3
      ? Array.from(sample.subarray(0, 3), (v) => (v / 255 - 0.5) * 24)
      : null
  }
  return {
    render,
    swap,
    cuts,
    pick,
    identify,
    locate,
    get sites() {
      return sites
    },
    get data() {
      return volumes.full
    },
  }
}
