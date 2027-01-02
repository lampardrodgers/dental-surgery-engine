import { camera } from './camera.js'
export { camera } from './camera.js'
import { envelope } from './envelope.js'
import { motionDensity } from './pacing.js'
import { panWindow } from './gesture.js'
import { changedRegion, projectRegion, insideEnvelope } from './regions.js'
import { instruments } from './instruments.js'
import { corePoint, focus, measureSites } from './sites.js'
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
import oralSource from './oral.glsl?raw'
import { oralDimensions, oralUniforms } from './oral-motion.js'
import inspect from './inspect.glsl?raw'
import effects from './effects.glsl?raw'
import { cutField } from './edit.js'
import { featureShader, instrumentID } from './features.js'
const fragment = source
  .replace('// MATERIAL_IDS', featureShader)
  .replace('// EFFECTS', effects)
  .replace('// ORAL_SCENE', oralDimensions + '\n' + oralSource)
import { depth, loadVolumes } from './volume.js'

const vertex = `
in vec3 position;
out vec2 uv;
void main(){
  uv=position.xy*.5+.5;
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`
const blitFragment = `
precision highp float;
precision highp sampler2D;
out vec4 frag;
uniform sampler2D src;
void main(){
  frag=texelFetch(src,ivec2(gl_FragCoord.xy),0);
}`
function field(bytes, size, format) {
  const map = new Data3DTexture(bytes, ...size)
  map.format = format
  map.internalFormat = format === RGBFormat ? 'RGB8' : format === RedFormat ? 'R8' : 'RGBA8'
  map.minFilter = map.magFilter = LinearFilter
  map.unpackAlignment = 1
  map.needsUpdate = true
  return map
}
export async function engine(canvas, invalidate = () => {}, mobileVolumes = false) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    preserveDrawingBuffer: true,
    antialias: false,
    powerPreference: 'high-performance',
  })
  let kit, activeInstrument
  const gl = renderer.getContext()
  // Select the model texture once. Motion and still frames always sample
  // the same field, so a gesture cannot switch to a different tooth shape.
  const compact =
    mobileVolumes ||
    gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) < depth ||
    matchMedia('(pointer:coarse) and (max-width: 940px), (pointer:coarse) and (max-height:585px)')
      .matches
  renderer.autoClear = false
  renderer.setClearColor(0x000000, 0)
  const grid = envelope()
  let volumes = await loadVolumes(false, 37, compact)
  grid.build(volumes)
  let sites = measureSites(volumes.full, 37)
  const cuts = cutField()
  let revision = cuts.revision
  const uniforms = {}
  const uniform = (key, ...values) => {
    let slot = uniforms[key]
    if (!slot) {
      slot = uniforms[key] = { value: values.length === 1 ? values[0] : values }
      return
    }
    if (values.length === 1) {
      slot.value = values[0]
      return
    }
    const arr = slot.value
    if (Array.isArray(arr) && arr.length === values.length) {
      for (let i = 0; i < values.length; i++) arr[i] = values[i]
    } else {
      slot.value = values
    }
  }
  function setPathUniforms(currentSites) {
    uniform('numPaths', currentSites.paths.length)
    for (const [name, k, d] of [
      ['pathX', 0, 0],
      ['pathZ', 0, 2],
      ['midX', 6, 0],
      ['midZ', 6, 2],
      ['endX', 12, 0],
      ['endZ', 12, 2],
      ['endY', 12, 1],
    ]) {
      uniform(
        name,
        currentSites.paths[0]?.[k][d] ?? 0,
        currentSites.paths[1]?.[k][d] ?? 0,
        currentSites.paths[2]?.[k][d] ?? 0,
        currentSites.paths[3]?.[k][d] ?? 0,
      )
    }
  }
  const dimensions = (source, size) => (source.half ? size.map((n) => n / 2) : size)
  function bindVolumes(data) {
    const update = (name, bytes, size, format) => {
      const old = uniforms[name]?.value
      const image = old?.image
      if (image && image.width === size[0] && image.height === size[1] && image.depth === size[2]) {
        image.data = bytes
        old.needsUpdate = true
      } else {
        uniform(name, field(bytes, size, format))
        old?.dispose()
      }
    }
    update('model', data.full, dimensions(data, [260, 300, depth]), RGBAFormat)
    update('bundles', data.bundles, data.bundleSize, RGBFormat)
    update('fiberPages', data.pages, [64, 72, 52], RGBAFormat)
  }
  bindVolumes(volumes)
  uniform('edits', field(cuts.pixels, cuts.size, RedFormat))
  setPathUniforms(sites)
  const scene = new Scene()
  const lens = new OrthographicCamera(-1, 1, 1, -1, 0, 80)
  const materials = {}
  const getMaterial = (key, defines) =>
    (materials[key] ??= new RawShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      glslVersion: GLSL3,
      uniforms,
      defines,
      blending: NoBlending,
    }))
  const exploreMat = getMaterial('explore', { EXPLORE: 1 })
  const tooth = new Mesh(new PlaneGeometry(2, 2), exploreMat)
  tooth.frustumCulled = false
  tooth.name = 'Tooth · signed tissue volumes'
  scene.add(tooth)
  // The color and the hit map come from the exact same ray. A hover only
  // redraws the inexpensive outline pass, never the volume or the pick pixel.
  const makeTarget = () =>
    new WebGLRenderTarget(1, 1, {
      count: 2,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      generateMipmaps: false,
      depthTexture: new DepthTexture(1, 1),
    })
  // Two persistent targets avoid reallocating the canvas and its attachments
  // as fingers land and lift. Picking always uses the current volume's ID map.
  const stillTarget = makeTarget()
  let target = stillTarget,
    gestureTarget
  // Paint uses hardware linear filtering for directional edge AA; surface IDs stay nearest.
  target.textures[0].minFilter = target.textures[0].magFilter = LinearFilter
  const screen = new Scene()
  const fullFrame = [0, 0, 1]
  let panFrame
  const display = {
    paint: { value: target.textures[0] },
    moving: { value: false },
    motionCrop: { value: fullFrame },
    windowOpen: { value: false },
    windowPaint: { value: target.textures[0] },
    surface: { value: target.textures[1] },
    depthMap: { value: target.depthTexture },
    selected: { value: -1 },
    ratio: { value: 1 },
    darkBacking: { value: 0 },
    invSize: { value: [1, 1] },
  }
  function tissueLayer() {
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
    return quad
  }
  screen.add(tissueLayer())
  const blitScene = new Scene()
  const blitUniforms = { src: { value: null } }
  const blitQuad = new Mesh(
    tooth.geometry,
    new RawShaderMaterial({
      vertexShader: vertex,
      fragmentShader: blitFragment,
      uniforms: blitUniforms,
      glslVersion: GLSL3,
      blending: NoBlending,
    }),
  )
  blitQuad.frustumCulled = false
  blitScene.add(blitQuad)
  let cached = null,
    priorView = null,
    priorEffect = null,
    windowTarget,
    msaaTarget,
    windowStamp,
    lastPresent = null
  const clipBuf = [0, 0, 0, 0]
  canvas.addEventListener('webglcontextlost', () => {
    cached = windowStamp = lastPresent = null
  })
  canvas.addEventListener('webglcontextrestored', () => {
    cached = windowStamp = lastPresent = null
    invalidate()
  })
  let current = 37
  async function swap(worn, code = 37) {
    const key = worn ? 'scan' : info(code).type
    if (current === key) {
      if (!worn && sites.profile.code !== code) {
        sites = measureSites(volumes.full, code)
        setPathUniforms(sites)
      }
      return
    }
    const next = await loadVolumes(worn, key, compact)
    bindVolumes(next)
    sites = measureSites(next.full, code)
    setPathUniforms(sites)
    grid.build(next)
    volumes = next
    current = key
  }
  const fxStamp = (fx) => {
    let s = ''
    for (const k in fx) {
      const v = fx[k]
      if (v === undefined) continue
      s += k + ':' + (Array.isArray(v) ? v.join(',') : v) + ';'
    }
    return s
  }
  function render(state, dprOverride = 0, interacting = false, pinching = false) {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    const nativeDpr = Math.min(3, Math.max(1.5, devicePixelRatio))
    const canvasRatio =
      dprOverride || Math.min(nativeDpr, Math.max(1, Math.sqrt(8500000 / (w * h))))
    const screenW = Math.round(w * canvasRatio),
      screenH = Math.round(h * canvasRatio)
    if (canvas.width !== screenW || canvas.height !== screenH) {
      renderer.setSize(screenW, screenH, false)
      stillTarget.setSize(screenW, screenH)
      cached = windowStamp = lastPresent = null
      msaaTarget?.setSize(screenW, screenH)
    }

    // Magnified cutaways, split parts and translucent tissues can fill
    // the screen with costly rays. Limit the volume pass alone during
    // motion. Keep the canvas, overlays and image exports at full density.
    // A procedure keeps the same rays, depth, edge filter and tool coverage
    // across playback, scrubbing and pause. This also preserves the cached
    // tissue outside the treatment site through instrument handoffs.
    const procedure = state.module === 'procedure' || !!state.action
    const moving =
      interacting &&
      !dprOverride &&
      !procedure &&
      (compact || pinching || canvasRatio > 1.5 || !!state.module)
    const ratio = moving ? motionDensity(w, h, canvasRatio, compact) : canvasRatio
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio)
    if (moving) {
      if (!gestureTarget) {
        gestureTarget = makeTarget()
        gestureTarget.textures[0].minFilter = gestureTarget.textures[0].magFilter = LinearFilter
      }
      gestureTarget.setSize(width, height)
    }
    const next = moving ? gestureTarget : stillTarget
    if (target !== next) {
      target = next
      display.paint.value = target.textures[0]
      display.surface.value = target.textures[1]
      display.depthMap.value = target.depthTexture
      display.moving.value = moving
      cached = lastPresent = windowStamp = null
    }
    display.invSize.value[0] = 1 / width
    display.invSize.value[1] = 1 / height
    const pose = camera(state, w, h)
    // Only a static study can reuse rays across a gesture. Lessons, tools,
    // changed viewing angles and exports always render from the live pose.
    panFrame =
      moving && pinching && !state.module && !state.action ? panWindow(panFrame, pose, w, h) : null
    const c = panFrame?.source ?? pose
    const crop = panFrame?.crop ?? fullFrame
    display.motionCrop.value = crop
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
    uniform(
      'archCut',
      profile.section[0],
      profile.section[1],
      profile.section[2],
      profile.section[3],
    )
    uniform('studio', +!state.worn)
    uniform('eye', c.forward.x, c.forward.y, c.forward.z)
    uniform('right', c.right.x, c.right.y, c.right.z)
    uniform('up', c.up.x, c.up.y, c.up.z)
    uniform('center', c.center.x, c.center.y, c.center.z)
    uniform('span', w / c.unit, h / c.unit)
    uniform('pxSize', h / (c.unit * height))
    uniform('split', state.explode)
    uniform('compact', +c.compact)
    uniform('plane', state.normal[0], state.normal[1], state.normal[2], state.cut)
    const fx = state.effect || {}
    // Prepare the tool meshes during the initial view. Start loading the
    // crown before its first appearance, even on a direct chapter jump.
    if (procedure) {
      if (!kit) {
        kit = instruments(invalidate, { backdrop: tissueLayer() })
        kit.precompile(renderer, lens)
      }
      if (fx.endo || fx.core !== undefined) kit.prepareCrown(sites)
    }
    const site = focus(sites, fx)
    tooth.material = !state.module
      ? exploreMat
      : state.module === 'disease'
        ? getMaterial('disease', { DISEASE: 1 })
        : fx.oral
          ? getMaterial('oral', { ORAL: 1 })
          : fx.manual
            ? getMaterial('manual', { MANUAL: 1 })
            : fx.endo
              ? state.explode
                ? getMaterial('endoSplit', { ENDO_SPLIT: 1 })
                : getMaterial('endo', { ENDODONTICS: 1 })
              : getMaterial('restore', { RESTORE: 1 })
    if (fx.oral) oralUniforms(uniform, sites, fx)
    const decay = fx.decay || 0
    const fracture = fx.fracture || 0
    const flare = fx.flare || 0
    const access = fx.access || 0
    const resin = fx.resin || 0
    const gum = fx.gum || 0
    uniform('endoState', decay, access, resin)
    uniform('diseaseState', decay, fracture, flare)
    uniform('restoreDisease', decay, fracture)
    uniform('restoreGum', gum)
    uniform('restoreTreatment', access, resin)
    const casePlane = state.module
      ? fx.site === 2
        ? 3
        : sites.front && !fx.site && (fx.centered || access || decay)
          ? 2
          : fx.centered || access || decay
            ? 1
            : 0
      : 0
    uniform('casePlane', casePlane, sites.base[0])
    if (state.module) {
      const side = state.open ? casePlane >= 2 : state.normal[0]
      const front = state.open ? casePlane < 2 : state.normal[2]
      c.toothSpan = fx.oral
        ? [-uniforms.bed.value[0], uniforms.bed.value[0]]
        : grid.toothSpan(
            c.right,
            profile.sign,
            side ? state.cut + (state.open && casePlane === 3 ? sites.base[0] : 0) : Infinity,
            front ? state.cut + (state.open && casePlane === 0 ? 1.5 : 0) : Infinity,
          )
    }
    if (state.module) {
      uniform('entry', site.point[0], site.point[1], site.point[2], site.radius)
      uniform('axis', site.normal[0], site.normal[1], site.normal[2], site.length)
      uniform('depthInfo', site.enamel, site.wall, site.cavity, fx.site || 0)
      uniform('apex', sites.apex[0], sites.apex[1], sites.apex[2])
      uniform('cusp', sites.roof, sites.top, +!!fx.fragment)
      uniform('radii', profile.radii[0], profile.radii[1])
      uniform('pathology', fx.wear || 0, fx.apical || 0, fx.necrosis || 0, gum)
      uniform('disease', decay, fracture, flare, fx.manual || 0)
      uniform('treatment', access, resin, fx.endo || 0)
      const burCuts = fx.cuts
      uniform(
        'work',
        burCuts ? burCuts[0] : 0,
        burCuts ? burCuts[1] : 0,
        burCuts ? burCuts[2] : 0,
        fx.bond || 0,
      )
      uniform('finishing', fx.cure || 0, fx.polish || 0, fx.chamber || 0, fx.crown || 0)
      uniform('extras', fx.reduction || 0, fx.trial || 0, fx.calculus || 0)
      uniform('luting', fx.cement || 0)
      uniform('sequence', fx.baseCure || 0, fx.air || 0, fx.temporary || 0, fx.subgingival || 0)
      // Begin at the first slice with missing tissue. Keep the filling
      // plane and the moving applicator on that same slice across teeth.
      let core = fx.core || 0
      if (core > 0 && core < 1)
        core = (corePoint(sites, core)[1] - 1.85) / (sites.top + 0.035 - 1.85)
      uniform('details', fx.spray || 0, fx.primer || 0, core, fx.buff || 0)
      const dry = fx.dry,
        clean = fx.clean,
        rinse = fx.rinse,
        fill = fx.fill
      uniform('dried', dry ? dry[0] : 0, dry ? dry[1] : 0, dry ? dry[2] : 0, dry ? dry[3] : 0)
      uniform(
        'cleaned',
        clean ? clean[0] : 0,
        clean ? clean[1] : 0,
        clean ? clean[2] : 0,
        clean ? clean[3] : 0,
      )
      uniform(
        'rinsed',
        rinse ? rinse[0] : 0,
        rinse ? rinse[1] : 0,
        rinse ? rinse[2] : 0,
        rinse ? rinse[3] : 0,
      )
      uniform(
        'packedCanals',
        fill ? fill[0] : 0,
        fill ? fill[1] : 0,
        fill ? fill[2] : 0,
        fill ? fill[3] : 0,
      )
    }
    const levels = state.opacity
    const op3 = fx.endo && fx.chamber === 1 ? 1 : levels[3]
    uniform('alpha', levels[0], levels[1], levels[2], op3)
    const hideVessels =
      fx.chamber === 1 && fx.clean?.slice(0, sites.paths.length).every((x) => x === 1)
    const fiberScale = hideVessels ? 0 : 1 - (fx.necrosis || 0)
    uniform('fibers', levels[4] * fiberScale, levels[5] * fiberScale, levels[6] * fiberScale)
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
    const pad = state.framePadding
    const padKey = pad ? pad[0] + ',' + pad[1] + ',' + pad[2] + ',' + pad[3] : ''
    // The volume and occupancy map depend on the source camera, whereas
    // the final composite and labels depend on the live finger position.
    const cameraKey = panFrame
      ? 'pan:' + c.center.x + ',' + c.center.y + ',' + c.center.z + ',' + c.unit
      : state.pan[0] + ',' + state.pan[1] + ',' + state.zoom
    const viewKey =
      current +
      '|' +
      state.tooth +
      '|' +
      state.yaw +
      '|' +
      state.pitch +
      '|' +
      cameraKey +
      '|' +
      padKey +
      '|' +
      levels[0] +
      ',' +
      levels[1] +
      ',' +
      levels[2] +
      ',' +
      levels[3] +
      ',' +
      levels[4] +
      ',' +
      levels[5] +
      ',' +
      levels[6] +
      '|' +
      state.face +
      '|' +
      state.solo +
      '|' +
      state.view +
      '|' +
      state.cut +
      '|' +
      state.normal[0] +
      ',' +
      state.normal[1] +
      ',' +
      state.normal[2] +
      '|' +
      state.open +
      '|' +
      state.explode +
      '|' +
      state.module +
      '|' +
      hideVessels +
      '|' +
      revision
    const bounded = insideEnvelope(fx)
    const useClipPlane = !state.open && !state.explode && bounded && state.cut < 12
    let clipPlane = null
    if (useClipPlane) {
      clipBuf[0] = state.normal[0]
      clipBuf[1] = state.normal[1]
      clipBuf[2] = state.normal[2]
      clipBuf[3] = state.cut
      clipPlane = clipBuf
    }
    const gridKey =
      state.tooth +
      '|' +
      w +
      ',' +
      h +
      ',' +
      width +
      ',' +
      height +
      ',' +
      ratio +
      '|' +
      padKey +
      '|' +
      state.yaw +
      ',' +
      state.pitch +
      ',' +
      cameraKey +
      ',' +
      state.explode +
      (useClipPlane
        ? '|p:' + state.normal[0] + ',' + state.normal[1] + ',' + state.normal[2] + ',' + state.cut
        : '')
    // A fixed tooth occupancy grid cannot describe an empty site or
    // lifted components. The oral shader clips each part independently.
    if (!fx.oral)
      uniform(
        'envelope',
        grid.project(
          c,
          state.worn ? 1 : profile.sign,
          state.explode,
          gridKey,
          width,
          height,
          ratio,
          clipPlane,
        ),
      )
    uniform('bounded', +bounded)
    const area = bounded ? grid.rect : null
    function drawVolume(destination, clip) {
      destination.scissorTest = !!clip
      if (clip) destination.scissor.set(...clip)
      renderer.setRenderTarget(destination)
      renderer.clear()
      if (!clip && area) {
        if (!area[2] || !area[3]) {
          renderer.setRenderTarget(null)
          return
        }
        renderer.setScissor(area[0], area[1], area[2], area[3])
        renderer.setScissorTest(true)
      }
      renderer.render(scene, lens)
      renderer.setRenderTarget(null)
      renderer.setScissorTest(false)
    }
    const stamp = state.module ? viewKey + '|' + fxStamp(fx) : viewKey
    if (cached !== stamp) {
      const box =
        cached && viewKey === priorView && !state.explode && changedRegion(priorEffect, fx, sites)
      const clip = box ? projectRegion(box, c, width, height, ratio) : null
      if (!clip || (clip[2] && clip[3])) {
        drawVolume(target, clip)
      }
      cached = stamp
      priorView = viewKey
      priorEffect = fx
    }
    display.selected.value = state.highlight === instrumentID ? -1 : (state.highlight ?? -1)
    display.ratio.value = ratio * crop[2]
    display.darkBacking.value = state.darkBacking ? 1 : 0
    // With the shell closed, an explicit selection can reveal an internal
    // structure. Render just that structure, without making the surrounding
    // enamel, roots, or neighbouring tissues translucent.
    const id = state.reveal
    const reveal =
      !state.module &&
      state.view === 'whole' &&
      state.solo < 0 &&
      display.selected.value === id &&
      levels[id] > 0 &&
      (id === 1 || id >= 3)
    display.windowOpen.value = reveal
    const nextWindow = id + '|' + stamp
    if (reveal && windowStamp !== nextWindow) {
      if (!windowTarget) {
        windowTarget = new WebGLRenderTarget(width, height, {
          count: 2,
          minFilter: NearestFilter,
          magFilter: NearestFilter,
          depthBuffer: false,
          generateMipmaps: false,
        })
        windowTarget.textures[0].minFilter = windowTarget.textures[0].magFilter = LinearFilter
        windowTarget.textures[1].format = RedFormat
        display.windowPaint.value = windowTarget.textures[0]
      }
      windowTarget.setSize(width, height)
      uniform('alpha', +(0 === id), +(1 === id), +(2 === id), +(3 === id))
      uniform('fibers', +(4 === id), +(5 === id), +(6 === id))
      drawVolume(windowTarget, null)
      windowStamp = nextWindow
    }
    const present =
      stamp +
      '|' +
      display.selected.value +
      '|' +
      reveal +
      '|' +
      display.darkBacking.value +
      (panFrame ? '|' + crop.join(',') : '')
    if (!state.action && lastPresent === present) return pose
    lastPresent = state.action ? null : present
    const drawScreen = () => {
      if (area && (!area[2] || !area[3])) return
      // Include a texel of padding on both sides for linear upsampling.
      // A cached pan additionally remaps UVs, so it uses the full quad.
      if (area && !panFrame) {
        if (moving) {
          const [x, y, dx, dy] = area
          const a = screenW / width,
            b = screenH / height
          renderer.setScissor(
            Math.floor((x - 1) * a),
            Math.floor((y - 1) * b),
            Math.ceil((dx + 3) * a),
            Math.ceil((dy + 3) * b),
          )
        } else renderer.setScissor(...area)
        renderer.setScissorTest(true)
      }
      renderer.render(screen, lens)
      if (area && !panFrame) renderer.setScissorTest(false)
    }
    activeInstrument = state.action?.automatic ? state.action : null
    if (state.action) {
      // Draw tissue and tools in one pass. Only the final colour is sampled
      // by the blit. Resolving their intermediate colours and depth separately
      // would waste bandwidth and may invalidate the first draw on tile GPUs.
      if (!msaaTarget) {
        msaaTarget = new WebGLRenderTarget(width, height, {
          samples: 4,
          minFilter: NearestFilter,
          magFilter: NearestFilter,
          depthBuffer: true,
          resolveDepthBuffer: false,
          storeMultisampledDepthBuffer: false,
          generateMipmaps: false,
        })
        blitUniforms.src.value = msaaTarget.texture
      }
      renderer.setRenderTarget(msaaTarget)
      renderer.clear()
      c.contact = kit.draw(renderer, lens, c, sites, state.action, state.highlight === instrumentID)
      renderer.setRenderTarget(null)
      renderer.clear()
      renderer.render(blitScene, lens)
    } else {
      renderer.clear()
      drawScreen()
    }
    return pose
  }
  const sample = new Uint8Array(4)
  function identify(x, y, defer = false) {
    const [u, v, scale] = display.motionCrop.value
    const px = Math.floor(u * target.width + (x * target.width * scale) / canvas.clientWidth)
    const top = (1 - v - scale) * target.height
    const py =
      target.height - 1 - Math.floor(top + (y * target.height * scale) / canvas.clientHeight)
    if (!cached || px < 0 || py < 0 || px >= target.width || py >= target.height) return -1
    if (display.windowOpen.value) {
      renderer.readRenderTargetPixels(windowTarget, px, py, 1, 1, sample)
      if (sample[3] > 127) return display.selected.value
    }
    if (defer) {
      // Do not wait on the GPU while playing. The inspector discards any
      // result overtaken by a pointer change, a drag or a new lesson.
      const bytes = new Uint8Array(4)
      return renderer
        .readRenderTargetPixelsAsync(target, px, py, 1, 1, bytes, undefined, 1)
        .then(() => materialAt(px, py, bytes))
    }
    renderer.readRenderTargetPixels(target, px, py, 1, 1, sample, undefined, 1)
    return materialAt(px, py, sample)
  }
  function materialAt(px, py, sample) {
    if (activeInstrument) {
      const obstruction =
        sample[3] && !activeInstrument.overlay
          ? new Vector3(...Array.from(sample.slice(0, 3), (v) => (v / 255 - 0.5) * 24))
          : null
      // Aim at the same device pixel centre as the volume sample. At
      // thin instrument edges a ray through the pixel corner can miss.
      if (
        kit.hits(
          (2 * px + 1) / target.width - 1,
          (2 * py + 1) / target.height - 1,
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
