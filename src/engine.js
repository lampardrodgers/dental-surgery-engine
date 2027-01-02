import { camera } from './camera.js'
export { camera } from './camera.js'
import { envelope } from './envelope.js'
import { gestureLoad, motionDensity } from './pacing.js'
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
  AlwaysDepth,
  LessEqualDepth,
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

const changeTile = 4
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
in vec2 uv;
out vec4 frag;
uniform sampler2D src;
uniform vec3 crop;
// Interpolate an already antialiased source without adding another soft
// edge. Combine the middle cubic weights into hardware-linear samples.
vec4 resample(vec2 coord){
  vec2 size=vec2(textureSize(src,0));
  vec2 pos=coord*size-.5;
  vec2 f=fract(pos), g=1.-f;
  vec2 lo=-.5*f*g*g, hi=-.5*g*f*f;
  vec2 mid=1.-lo-hi;
  vec2 base=floor(pos)+.5;
  vec2 t=f*(.5+f*(2.-1.5*f))/mid;
  vec2 uv1=(base+t)/size;
  vec2 uv0=(base-1.)/size, uv2=(base+2.)/size;
  vec4 nw=texture(src,base/size), ne=texture(src,(base+vec2(1.,0.))/size);
  vec4 sw=texture(src,(base+vec2(0.,1.))/size), se=texture(src,(base+1.)/size);
  vec4 a=mix(mix(nw,ne,t.x),mix(sw,se,t.x),t.y);
  vec4 x=lo.x*texture(src,vec2(uv0.x,uv1.y))+hi.x*texture(src,vec2(uv2.x,uv1.y));
  vec4 y=lo.y*texture(src,vec2(uv1.x,uv0.y))+hi.y*texture(src,vec2(uv1.x,uv2.y));
  vec4 color=(mid.x*mid.y*a+x*mid.y+y*mid.x)/(1.-(lo.x+hi.x)*(lo.y+hi.y));
  // Bound the reconstruction to the four adjacent colours. This keeps a
  // bright rim from appearing around dark vessels and the transparent edge.
  color=clamp(color,min(min(nw,ne),min(sw,se)),max(max(nw,ne),max(sw,se)));
  return vec4(min(color.rgb,vec3(color.a)),color.a);
}
void main(){
  frag=crop.z>0.?resample(crop.xy+uv*crop.z):texelFetch(src,ivec2(gl_FragCoord.xy),0);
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
      // Updated tissue may recede behind its previous depth. The volume
      // is a single quad, so an updated ray always owns its depth sample.
      depthFunc: defines.DISEASE ? AlwaysDepth : LessEqualDepth,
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
  const panLoad = gestureLoad(),
    turnLoad = gestureLoad(),
    playbackLoad = gestureLoad()
  let panFrame, panRatio
  const display = {
    paint: { value: target.textures[0] },
    windowOpen: { value: false },
    windowPaint: { value: target.textures[0] },
    surface: { value: target.textures[1] },
    depthMap: { value: target.depthTexture },
    selected: { value: -1 },
    ratio: { value: 1 },
    darkBacking: { value: 0 },
    invSize: { value: [1, 1] },
  }
  function tissueLayer(withDepth = false) {
    const quad = new Mesh(
      tooth.geometry,
      new RawShaderMaterial({
        vertexShader: vertex,
        fragmentShader: inspect,
        defines: withDepth ? { WRITE_DEPTH: 1 } : {},
        depthWrite: withDepth,
        depthTest: withDepth,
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
  const noCrop = [0, 0, 0]
  const blitUniforms = { src: { value: null }, crop: { value: noCrop } }
  const blitQuad = new Mesh(
    tooth.geometry,
    new RawShaderMaterial({
      vertexShader: vertex,
      fragmentShader: blitFragment,
      depthWrite: false,
      depthTest: false,
      uniforms: blitUniforms,
      glslVersion: GLSL3,
      blending: NoBlending,
    }),
  )
  blitQuad.frustumCulled = false
  blitScene.add(blitQuad)
  renderer.compile(blitScene, lens)
  function presentColor(source, crop = noCrop) {
    blitUniforms.src.value = source.texture
    blitUniforms.crop.value = crop
    renderer.setRenderTarget(null)
    renderer.clear()
    renderer.render(blitScene, lens)
  }
  let cached = null,
    motionColor,
    resolved = null,
    priorView = null,
    priorEffect = null,
    windowTarget,
    msaaTarget,
    windowStamp,
    lastPresent = null
  let changeMap,
    sampleIndex = 0,
    partial = false,
    previousRun = 0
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
  function render(state, dprOverride = 0, { gesture, playback = 0 } = {}) {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight)
    const nativeDpr = Math.min(3, Math.max(1.5, devicePixelRatio))
    const canvasRatio =
      dprOverride || Math.min(nativeDpr, Math.max(1, Math.sqrt(8500000 / (w * h))))
    const screenW = Math.round(w * canvasRatio),
      screenH = Math.round(h * canvasRatio)
    if (canvas.width !== screenW || canvas.height !== screenH) {
      panFrame = null
      renderer.setSize(screenW, screenH, false)
      stillTarget.setSize(screenW, screenH)
      cached = windowStamp = lastPresent = null
      msaaTarget?.setSize(screenW, screenH)
    }

    // Lessons keep the same rays, edge filter, depth and tissue IDs across
    // playback, scrubbing and pause. A local change can then reuse the rest
    // of the previous frame, even when playback starts or the thumb lifts.
    const procedure = state.module === 'procedure' || !!state.action
    const preview = gesture && !dprOverride && !procedure && (compact || canvasRatio > 1.5)
    const pose = camera(state, w, h)
    const previous = panFrame
    panFrame = preview && gesture === 'pan' ? panWindow(previous, pose, w, h) : null
    // Continue using the original rays until this crop actually needs a
    // new projection. A load change must never invalidate a reusable pan.
    let ratio = canvasRatio
    if (panFrame) {
      const pressure = panLoad()
      if (panFrame.source !== previous?.source) {
        panRatio = motionDensity(w, h, canvasRatio, compact, true, pressure)
      }
      ratio = panRatio
    } else if (preview) {
      ratio = motionDensity(w, h, canvasRatio, compact, false, turnLoad())
    }
    const reduced = ratio < canvasRatio
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio)
    if (reduced) {
      if (!gestureTarget) {
        gestureTarget = makeTarget()
        gestureTarget.textures[0].minFilter = gestureTarget.textures[0].magFilter = LinearFilter
      }
      if (gestureTarget.width !== width || gestureTarget.height !== height) {
        gestureTarget.setSize(width, height)
        cached = lastPresent = windowStamp = null
      }
    }
    const next = reduced ? gestureTarget : stillTarget
    if (target !== next) {
      target = next
      display.paint.value = target.textures[0]
      display.surface.value = target.textures[1]
      display.depthMap.value = target.depthTexture
      cached = lastPresent = windowStamp = null
    }
    display.invSize.value[0] = 1 / width
    display.invSize.value[1] = 1 / height
    const c = panFrame?.source ?? pose
    const crop = panFrame?.crop ?? fullFrame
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
        kit = instruments(invalidate, { backdrop: tissueLayer(true) })
        kit.precompile(renderer, lens)
      }
      if (fx.endo || fx.core !== undefined) kit.prepareCrown(sites)
    }
    const site = focus(sites, fx)
    tooth.material = !state.module
      ? exploreMat
      : state.module === 'disease'
        ? getMaterial('disease', { DISEASE: 1, CHANGE_TILE: changeTile })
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
      pose.toothSpan = fx.oral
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
    function drawVolume(destination, clip, preserve = false) {
      destination.scissorTest = !!clip
      if (clip) destination.scissor.set(...clip)
      renderer.setRenderTarget(destination)
      if (!preserve) renderer.clear()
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
    // A magnified interior can fill the canvas with long, layered rays.
    // On smaller canvases wait for repeated misses before doing the extra
    // change pass. Its result is only a work mask, never a displayed image.
    const continuous =
      playback &&
      playback === previousRun &&
      !dprOverride &&
      cached &&
      viewKey === priorView &&
      state.module === 'disease' &&
      state.view !== 'whole' &&
      state.zoom >= 1.5 &&
      insideEnvelope(priorEffect) === bounded
    previousRun = playback
    if (partial && (!continuous || (!gesture && cached === stamp))) {
      // Resolve the last fine details on a stationary beat, pause, seek,
      // export or camera change, even when the time stamp is identical.
      cached = lastPresent = null
      partial = false
    }
    if (cached !== stamp) {
      const box =
        cached && viewKey === priorView && !state.explode && changedRegion(priorEffect, fx, sites)
      let clip = box ? projectRegion(box, c, width, height, ratio) : null
      const incremental =
        continuous &&
        (!clip || clip[2] * clip[3] > (width * height) / 3) &&
        (width * height >= 4_000_000 || playbackLoad() > 0)
      if (partial && !incremental) clip = null
      if (incremental) {
        if (!changeMap) {
          changeMap = new WebGLRenderTarget(1, 1, {
            count: 2,
            depthBuffer: false,
            generateMipmaps: false,
          })
          changeMap.textures[1].format = RedFormat
        }
        changeMap.setSize(Math.ceil(width / changeTile), Math.ceil(height / changeTile))
        uniform('changePass', 1)
        uniform('comparison', target.textures[0])
        uniform('previousSurface', target.textures[1])
        uniform('sampleOffset', sampleIndex % changeTile, Math.floor(sampleIndex / changeTile))
        // Seven is coprime to sixteen. Visit every native pixel in each
        // 4x4 tile in turn, including small details between probe points.
        sampleIndex = (sampleIndex + 7) % (changeTile * changeTile)
        drawVolume(changeMap, [0, 0, changeMap.width, changeMap.height])
        uniform('changePass', 2)
        uniform('comparison', changeMap.texture)
        uniform('previousSurface', null)
        drawVolume(target, clip, true)
      } else if (!clip || (clip[2] && clip[3])) {
        if (state.module === 'disease') {
          uniform('changePass', 0)
          uniform('sampleOffset', 0, 0)
          uniform('comparison', null)
          uniform('previousSurface', null)
        }
        drawVolume(target, clip)
      }
      partial = Boolean(incremental)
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
    const look =
      stamp + '|' + display.selected.value + '|' + reveal + '|' + display.darkBacking.value
    const present = panFrame ? look + '|' + crop.join(',') : look
    if (!state.action && lastPresent === present) return pose
    if (!lastPresent || state.action || (!panFrame && !reduced)) resolved = null
    lastPresent = state.action ? null : present
    const drawScreen = () => {
      if (area && (!area[2] || !area[3])) return
      if (area) {
        renderer.setScissor(...area)
        renderer.setScissorTest(true)
      }
      renderer.render(screen, lens)
      if (area) renderer.setScissorTest(false)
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
      }
      renderer.setRenderTarget(msaaTarget)
      renderer.clear()
      c.contact = kit.draw(renderer, lens, c, sites, state.action, state.highlight === instrumentID)
      presentColor(msaaTarget)
    } else if (panFrame || reduced) {
      // Resolve the directional AA at source texel centres, before applying
      // the continuous crop. Reusing this colour buffer keeps subpixel pans
      // smooth without tracing or filtering the same vessels every frame.
      if (resolved !== look) {
        if (!motionColor) {
          motionColor = new WebGLRenderTarget(width, height, {
            depthBuffer: false,
            generateMipmaps: false,
          })
        }
        motionColor.setSize(width, height)
        renderer.setRenderTarget(motionColor)
        renderer.clear()
        drawScreen()
        resolved = look
      }
      presentColor(motionColor, crop)
    } else {
      renderer.clear()
      drawScreen()
    }
    return pose
  }
  const sample = new Uint8Array(4)
  function identify(x, y, defer = false) {
    const [u, v, scale] = panFrame?.crop ?? fullFrame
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
