import { fdiCodes, modelKey } from '../../src/dentition.js'
import { lessons } from '../../src/cases.js'

// Route the live pointer to the visible stage badge. Practice has dedicated
// handles and guide lines, so a second leader would obscure the active point.
export function statusLeader({ u, v, badgeX, radius, sample, width, span }) {
  if (sample.practice || v < 58 || width < 280) return ''
  // Pin the rail to the stage, independent of transient title widths and
  // the instrument crossing the centre. Only the contact moves during a pass.
  const y = v - Math.min((v - 36) * 0.41, 33)
  // SceneTools places a 44pt control 13pt from the leading edge. Round
  // the top of the rail inwards even when a close-up fills the screen.
  const outer = Math.max(28, badgeX - Math.max(span + 18, 83))
  const head = Math.max(68, outer)
  const bend = Math.min(105, Math.max(42, y - 8))
  const space = Math.max(0, bend - 62)
  const x = head + ((outer - head) * space) / 43
  const end = badgeX - 22
  const distance = Math.hypot(x - u, y - v)
  if (distance < radius + 9) return ''
  const along = (d) => [u + ((x - u) * d) / distance, v + ((y - v) * d) / distance].join(' ')
  const turn = space ? `C${x} ${bend - space * 0.5} ${head} ${62 + space * 0.5} ${head} 62` : ''
  return `M${along(radius)}L${along(distance - 8)}Q${x} ${y} ${x} ${y - 8}V${bend}${turn}V42Q${head} 35 ${end} 28`
}

// The legend occupies the gap between the two bottom SwiftUI buttons. Its
// hit boxes and the camera inset stay put when layers are hidden or picked.
export function stageLegend(items, width, height, teaching) {
  const available = Math.min(520, width - (width < 350 ? 108 : 126))
  const columns = teaching ? Math.min(items.length, Math.max(2, Math.floor(available / 75))) : 4
  if (!columns || available < 116) return ''
  const cell = Math.min(teaching ? 112 : 90, available / columns)
  const rows = Math.ceil(items.length / columns)
  return items
    .map(({ name, tone, hidden }, index) => {
      if (hidden) return ''
      const row = Math.floor(index / columns)
      const count = Math.min(columns, items.length - row * columns)
      const x = width / 2 + ((index % columns) - (count - 1) / 2) * cell
      const y = height - 17 - (rows - row - 1) * 24
      const size = Math.min(12, (cell - 16) / name.length)
      const left = x - (name.length * size + 13) / 2
      return `<rect class="legendHit" x="${x - cell / 2 + 1}" y="${y - 11}"
      width="${cell - 2}" height="23" rx="8"/>
      <circle cx="${left + 4}" cy="${y}" r="4" fill="${tone}"/>
      <text class="legendText" x="${left + 13}" y="${y + 4}" font-size="${size}">${name}</text>`
    })
    .join('')
}

// Use the available vertical span as a pair. Clamping each handle separately
// can place the upper label on the lower button on short phones.
export function canalRow(side, index, anchors, bottom) {
  const top = 54
  if (side.length === 1) return Math.max(top, anchors[index][1] - 32)
  const spacing = Math.min(80, (bottom - top) / (side.length - 1))
  const span = spacing * (side.length - 1)
  const middle = (anchors[side[0]][1] + anchors[side.at(-1)][1]) / 2
  const first = Math.max(top, Math.min(middle - span / 2, bottom - span))
  return first + side.indexOf(index) * spacing
}

// Keep state in one place. SwiftUI sends semantic actions and receives small,
// immutable snapshots. Picking, gestures and animation never cross the bridge.
export function connectStudio(controller) {
  const { s, app, player, practice } = controller
  const main = document.querySelector('main')
  const atlas = document.getElementById('atlas')
  const send = (type, value) => window.webkit.messageHandlers.studio.postMessage({ type, value })
  const notice = (text) => send('notice', text)
  let arch = null
  let started = false
  let loading = false
  let previous = ''
  let previousSave = ''
  let saveTimer = 0
  let lastFrame = 0
  let finalFrame = 0
  let lastWrite = 0
  const inTour = () => main.classList.contains('tour')

  function save() {
    clearTimeout(saveTimer)
    if (!started || loading || controller.settings.busy) return
    const text = controller.currentSession()
    lastWrite = performance.now()
    if (text === previousSave) return
    previousSave = text
    send('checkpoint', text)
  }
  function update(force = false) {
    if (!started || loading || controller.settings.busy) return
    const now = performance.now()
    if (!force && now - lastFrame < 80) {
      if (!finalFrame) finalFrame = setTimeout(() => update(true), 85)
      return
    }
    clearTimeout(finalFrame)
    finalFrame = 0
    lastFrame = now
    const { caseIndex, brushRadius, dragBur, lights, clinic } = controller.settings
    const state = {
      tooth: s.tooth,
      worn: s.worn,
      module: s.module || '',
      view: s.view,
      opacity: s.opacity,
      pinned: s.pinned,
      solo: s.solo,
      face: s.face,
      tags: s.tags,
      rotate: s.rotate,
      zoom: s.zoom >= 5 ? 5 : s.zoom <= 0.56 ? 0.56 : 1,
      axis: s.normal[0] ? 1 : s.normal[1] ? 2 : 0,
      amount:
        s.view === 'section' ? s.cut / (s.normal[0] ? 7.5 : s.normal[1] ? 10 : 6.5) : s.explode,
      plain: main.classList.contains('plain'),
      touring: inTour(),
      lights,
      clinic,
      notes: document.getElementById('calloutToggle').getAttribute('aria-pressed') === 'true',
      caseIndex,
      brushRadius,
      dragBur,
      strokes: app.cuts.count,
      playback: player.playback,
      practice: practice.status,
      arch: atlas.open ? arch : null,
    }
    const json = JSON.stringify(state)
    if (json !== previous) {
      send('state', json)
      previous = json
    }
    clearTimeout(saveTimer)
    const delay = state.playback?.playing ? 2400 : 450
    saveTimer = setTimeout(save, Math.max(0, Math.min(delay, 2600 - (now - lastWrite))))
  }
  // The same handlers are used for simple controls on both platforms.
  // Never accept a selector, path, or script from a document or from Swift.
  function activate(button) {
    if (button && !button.disabled) button.click()
  }
  function input(el, value) {
    if (!el || el.disabled || !Number.isFinite(value)) return
    el.value = String(value)
    el.dispatchEvent(new Event('input'))
  }
  function suspend() {
    player.pause()
    practice.halt()
    controller.endBrush()
    if (s.rotate) activate(document.getElementById('orbit'))
    save()
  }
  const actions = {
    async start(text) {
      if (text) {
        try {
          await controller.restoreSession(text)
        } catch {
          notice('上次的演示无法恢复，已打开默认牙位。')
        }
      }
      started = true
    },
    suspend,
    export: () => controller.currentSession(),
    import: (text) => controller.restoreSession(text),
    image: () => controller.captureImage().split(',')[1],
    module(mode) {
      if (['', 'disease', 'procedure'].includes(mode)) return controller.enterModule(mode)
    },
    tooth(code) {
      if (code === 0) return controller.selectModel('scan')
      if (fdiCodes.includes(code)) return controller.selectModel(modelKey({ tooth: code }))
    },
    view(name) {
      if (!['whole', 'anatomy', 'section', 'xray', 'explode'].includes(name)) return
      player.manualCamera()
      controller.switchView(name)
    },
    amount: (n) => input(document.querySelector('#setting input'), n * 100),
    axis: (i) => activate(document.querySelectorAll('[data-axis]')[i]),
    select: (i) => activate(document.querySelectorAll('[data-pick]')[i]),
    visible: (i) => activate(document.querySelectorAll('[data-eye]')[i]),
    solo: (i) => activate(document.querySelectorAll('[data-solo]')[i]),
    transparency: (n) => input(document.querySelector('#details input'), n * 100),
    lesson(i) {
      if (!practice.active && Number.isInteger(i) && lessons[s.module]?.[i])
        controller.changeCase(i)
    },
    edition: (id) => (practice.active ? practice : player).setEdition(id),
    step: player.step,
    jump: player.seek,
    cue: player.cue,
    time: player.scrub,
    scrubbing: (active) => player.scrubMode(active === true),
    play: player.toggle,
    compare: player.compare,
    pause: player.pause,
    follow: player.toggleFollow,
    rate: (n) => {
      if ([0.5, 1, 1.5, 2].includes(n)) player.setRate(n)
    },
    practice: player.startPractice,
    radius: (n) => input(document.getElementById('radius'), n * 10),
    tour: () => controller.showRoom(!inTour()),
    async atlas() {
      if (atlas.open) atlas.close()
      else if (!practice.active) {
        suspend()
        await controller.openAtlas()
      }
    },
    jaw: (mode) =>
      activate([...document.querySelectorAll('[data-arch]')].find((b) => b.dataset.arch === mode)),
    angle: (n) => input(document.getElementById('jawAngle'), n),
    fdi: (id) =>
      activate(
        [...document.querySelectorAll('[data-fdi]')].find((b) => Number(b.dataset.fdi) === id),
      ),
  }
  for (const id of [
    'face',
    'tags',
    'calloutToggle',
    'reset',
    'orbit',
    'zoomIn',
    'zoomOut',
    'all',
    'leaveAction',
    'stepUndo',
    'confirmStep',
    'recenter',
    'restart',
    'dragBur',
    'undo',
    'clear',
    'roomLight',
    'roomReset',
    'plain',
    'gum',
    'ids',
    'archReset',
  ])
    actions[id] = () => activate(document.getElementById(id))

  // Await the same async selection as the map's buttons. A synthetic click
  // would return before the tooth swap and the lesson restoration finish.
  for (const id of ['goTooth', 'goAnatomy'])
    actions[id] = () => atlas.open && document.getElementById(id).onclick()

  window.dental = async (action, value) => {
    if (!Object.hasOwn(actions, action)) throw Error('未知操作')
    // A swap or restore can span several frames. Never checkpoint a partially
    // loaded model or send the old camera to a just-selected tooth.
    if (loading || controller.settings.busy) return null
    if (['tooth', 'goTooth', 'goAnatomy', 'start', 'import', 'module'].includes(action))
      loading = true
    try {
      const result = await actions[action](value)
      return typeof result === 'string' ? result : null
    } finally {
      loading = false
      update(true)
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend()
    else controller.render()
  })
  atlas.addEventListener('close', () => {
    arch = null
    controller.render()
  })
  send('ready', true)
  return {
    update,
    notice,
    arch(value) {
      arch = value
      update()
    },
  }
}
