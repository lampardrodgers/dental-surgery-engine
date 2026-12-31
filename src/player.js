import { clamp } from './state.js'
import { lessons } from './cases.js'
import { treatments, newAttempt } from './treatment.js'
import { lessonCamera, sampleLesson, track } from './timeline.js'
import { along, canalPoint, focus } from './sites.js'

const $ = (name) => document.querySelector(name)
const set = (el, text) => {
  if (el.textContent !== text) el.textContent = text
}
const readable = (ms) =>
  Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0')
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const landmarks = [
  ['健康', '脱矿', '釉质龋', '牙本质龋', '深龋'],
  ['完整', '裂纹', '折断'],
  ['健康', '冠髓', '根髓'],
  ['健康', '脱矿', '浅龋', '扩展', '深龋'],
  ['暴露', '变色', '缺损', '加深'],
  ['原形', '磨平', '加重', '露黄'],
  ['正常', '髓病变', '根尖周', '扩大'],
  ['健康', '红肿', '骨丧失', '退缩'],
]
export function makePlayer({ s, sites, render, svg, slider, begin }) {
  let line,
    course,
    index = 0,
    module = '',
    name = '',
    cursor = 0,
    playing = false,
    frame = 0,
    last = 0
  let speed = 1,
    goal = null,
    wantsFollow = false,
    before = false,
    sample = null
  const clinic = () => module === 'procedure'
  const enabled = () => !!line && s.module === module && !$('main.working')
  const spots = $('#trace')
  function pause() {
    playing = false
    cancelAnimationFrame(frame)
    frame = 0
    if (line) syncPlay()
  }
  function close() {
    pause()
    line = null
    cursor = 0
    s.action = null
    sample = null
    spots.replaceChildren()
  }
  function follow(v) {
    if (!enabled() || !clinic()) return
    wantsFollow = v
    $('#follow').setAttribute('aria-pressed', String(wantsFollow))
    if (v) {
      s.rotate = false
      $('#orbit').setAttribute('aria-pressed', 'false')
      $('#setting').hidden = true
      s.normal = [0, 0, 1]
      s.explode = 0
      display()
    }
  }
  function pose() {
    const location = lessonCamera(index, cursor, sites(), line)
    Object.assign(s, location)
    s.open = location.cut < 9.9
    s.view = s.open ? 'anatomy' : location.opacity[0] < 0.55 ? 'xray' : 'whole'
    $('#viewport').className = s.view
    for (const b of document.querySelectorAll('[data-view]'))
      b.classList.toggle('active', s.view === b.dataset.view)
  }
  function syncPlay() {
    const button = $('#play')
    if (!button) return
    const label = playing ? '暂停' : cursor >= line.last ? '重播' : cursor > 0 ? '继续' : '播放'
    set(button, label)
    button.setAttribute('aria-pressed', String(playing))
    $('#lesson').classList.toggle('playing', playing)
  }
  function updateCue() {
    const { task, title, description, section, spot, slot, n, values } = sample
    const isOp = clinic()
    const phase = isOp ? section + ' / ' + line.last : Math.round((cursor / line.last) * 100) + '%'
    set($('#topic'), title)
    set($('#description'), description)
    set($('#count'), before ? '对照' : phase)
    const crumb = before ? (isOp ? '治疗前' : '健康对照') : title
    const segment = spot ? ' · ' + spot + ' ' + (slot + 1) + '/' + n : ''
    set($('#mini'), name + '　' + crumb + segment)
    if (isOp) {
      const intro = treatments[index].tasks[0]
      const object = ['crown', 'trial', 'cement'].includes(task?.tool)
      set(
        $('#deviceTitle'),
        object ? '修复体' : task?.tool === 'review' ? '观察对象' : task ? '使用器械' : '首个器械',
      )
      set($('#device'), task?.device || intro.device)
      set($('#material'), task?.material || intro.material)
      set($('#supplyTitle'), task ? materialTitle(task.tool) : '首先观察')
      $('#supplies').classList.toggle('intro', !task)
      const channels = $('#channels')
      const parts = values || [task ? 1 : 0]
      const introText = before ? '治疗前' : task ? '本步完成' : '准备开始'
      const lbl = spot
        ? spot + ' · ' + (slot + 1) + ' / ' + n
        : !values
          ? introText
          : sample.value <= 0
            ? '观察位置'
            : sample.value >= 1
              ? '本步完成'
              : '动作进度'
      // A stable meter keeps the scrubber in place when the number of
      // roots changes, and avoids rebuilding the controls on every frame.
      if (parts.length !== channels.childElementCount - 1) {
        channels.replaceChildren(
          document.createElement('span'),
          ...parts.map(() => document.createElement('i')),
        )
      }
      set(channels.firstChild, lbl)
      parts.forEach((v, i) => {
        const meter = channels.children[i + 1]
        meter.className = v === 1 ? 'done' : i === slot ? 'now' : ''
        meter.style.setProperty('--part', 100 * v + '%')
      })
    }
    const time = line.timeAt(cursor)
    slider($('#timeline'), time)
    $('#timeline').setAttribute('aria-valuetext', readable(time) + ' ' + title)
    set($('#elapsed'), readable(time) + ' / ' + readable(line.total))
    $('#back').disabled = cursor <= 0
    $('#next').disabled = cursor >= line.last
    const compare = $('#compare')
    compare.disabled = cursor <= 0
    compare.setAttribute('aria-pressed', String(before))
    set(compare.querySelector('span'), before ? '返回当前画面' : isOp ? '对比治疗前' : '对比健康牙')
    for (const button of document.querySelectorAll('[data-point]')) {
      const k = +button.dataset.point
      button.classList.toggle('passed', k <= cursor)
      button.classList.toggle('current', k === section)
      if (k === section) button.setAttribute('aria-current', 'step')
      else button.removeAttribute('aria-current')
    }
    syncPlay()
  }
  function materialTitle(tool) {
    if (['bur', 'spoon', 'file'].includes(tool)) return '处理对象'
    if (tool === 'review') return '后续观察'
    if (['wash', 'spray', 'scaler'].includes(tool)) return '冲洗用液'
    return '本例材料'
  }
  function display() {
    if (!line) return
    sample = sampleLesson(module, index, before ? 0 : cursor, sites(), line)
    if (wantsFollow && !before) pose()
    s.effect = sample.effect
    s.action = s.view === 'explode' ? null : sample.action
    updateCue()
    render()
  }
  function seek(pos) {
    pause()
    if (!line) return
    before = false
    cursor = clamp(pos, 0, line.last)
    display()
  }
  function animate(now) {
    if (!enabled() || !playing) return
    const t = line.timeAt(cursor),
      end = line.timeAt(goal ?? line.last)
    const elapsed = clamp(now - last, 0, 145)
    last = now
    const scale = goal === null ? 1 : clinic() ? 1.45 : 2.2
    const delta = speed * elapsed * scale
    if (Math.abs(end - t) <= delta) {
      cursor = goal ?? line.last
      pause()
      display()
      return
    }
    cursor = line.positionAt(t + Math.sign(end - t) * delta)
    display()
    frame = requestAnimationFrame(animate)
  }
  function play(target = null) {
    pause()
    if (!enabled()) return
    before = false
    goal = target
    if (target === null && cursor >= line.last) cursor = 0
    if (target !== null && reduce()) {
      seek(target)
      return
    }
    playing = true
    last = performance.now()
    display()
    frame = requestAnimationFrame(animate)
  }
  function toggle() {
    if (playing) pause()
    else play()
  }
  function compare() {
    pause()
    before = !before
    display()
  }
  function bind(which, label, autoplay) {
    close()
    module = s.module
    index = which
    name = label
    course = lessons[module][which]
    if (course.manual) return
    line = track(module, index, sites().paths.length)
    before = false
    wantsFollow = clinic()
    const panel = $('#lesson')
    const actions = clinic() && index < 2
    panel.insertAdjacentHTML(
      'beforeend',
      (clinic()
        ? '<div id="supplies"><div><b id="deviceTitle">使用器械</b><span id="device"></span></div><div><b id="supplyTitle"></b><span id="material"></span></div></div><div id="channels"></div>'
        : '') +
        '<div class="playerTime"><output id="elapsed"></output>' +
        (clinic()
          ? '<button id="follow" title="自动跟随器械" aria-pressed="true">' +
            svg('Focus') +
            '跟随</button>'
          : '') +
        '<select id="rate" aria-label="播放速度">' +
        [0.5, 1, 1.5, 2].map((n) => '<option value="' + n + '">' + n + '×</option>').join('') +
        '</select></div>' +
        '<div id="seekLine"><input id="timeline" type="range" min="0" step="1" max="' +
        line.total +
        '" aria-label="连续演示进度"></div>' +
        '<div id="chapters">' +
        course.stages
          .map(
            ([title], i) =>
              '<button data-point="' +
              i +
              '" title="查看' +
              title +
              '" aria-label="查看' +
              title +
              '">' +
              (clinic() ? i || '始' : landmarks[index][i]) +
              '</button>',
          )
          .join('') +
        '</div>' +
        '<div class="steps"><button id="back">上一步</button><button id="play" class="primary">播放</button><button id="next">下一步</button></div>' +
        '<button id="compare">' +
        svg('ArrowLeftRight') +
        '<span></span></button>' +
        (actions
          ? '<button id="startPractice" class="primary">' + svg('Drill') + '动手练习</button>'
          : '') +
        '<small>时间轴表示演示进度，临床过程已简化。</small>',
    )
    $('#chapters').classList.toggle('conditions', !clinic())
    $('#rate').value = String(speed)
    $('#rate').onchange = (e) => {
      speed = Number(e.target.value)
    }
    $('#timeline').onpointerdown = pause
    $('#timeline').oninput = (e) => seek(line.positionAt(Number(e.target.value)))
    $('#timeline').onkeydown = (e) => {
      if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault()
        const sign = ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1
        seek(line.positionAt(line.timeAt(cursor) + sign * (e.shiftKey ? 1000 : 120)))
      }
    }
    $('#compare').onclick = compare
    if (clinic()) $('#follow').onclick = () => follow(!wantsFollow)
    $('#back').onclick = () => play(Math.max(0, Math.ceil(cursor) - 1))
    $('#next').onclick = () => play(Math.min(line.last, Math.floor(cursor) + 1))
    $('#play').onclick = toggle
    $('#chapters').onclick = (e) => {
      const point = e.target.closest('[data-point]')
      if (point) seek(Number(point.dataset.point))
    }
    if (actions)
      $('#startPractice').onclick = () => {
        const inProgress = !before && cursor > 0 && cursor < line.last
        const attempt = inProgress
          ? sample.attempt || newAttempt(index, sites().paths.length, Math.floor(cursor))
          : null
        begin(index, attempt)
      }
    seek(0)
    if (autoplay && !clinic() && !reduce()) play()
  }
  function prepare() {
    if (enabled() && sample)
      s.action = s.view === 'explode' || s.view === 'section' ? null : sample.action
  }
  function position(cam) {
    if (!enabled() || !sample || before || s.tags || s.view === 'explode' || s.view === 'section') {
      if (spots.hasChildNodes()) spots.replaceChildren()
      return
    }
    const data = sites()
    const { task, slot, effect: fx, value, spot } = sample
    let point,
      color = '#337afa',
      trail = ''
    if (task?.kind === 'canals' && spot) {
      const path = data.paths[slot]
      const u = value
      point = canalPoint(path, 0.14 + 0.84 * u)
      color = task.tool === 'cone' ? '#eb7b18' : '#187fe6'
      const trace = path
        .slice(2)
        .map((pt) => cam.project(pt).join(','))
        .join(' ')
      trail =
        '<polyline points="' +
        trace +
        '" fill="none" stroke="' +
        color +
        '" stroke-width="2" stroke-dasharray="4 4"/>'
    } else if (!clinic() && cursor > 0.018) {
      color = '#e78534'
      if (index === 6 && fx.apical > 0) point = data.apex
      else if ([0, 2, 3, 4, 6].includes(index)) {
        const site = focus(data, fx)
        const lesion = fx.decay || 0
        const reach =
          site.enamel * Math.min(1, lesion / 0.48) +
          Math.max(0, (lesion - 0.48) / 0.52) * (site.wall - site.enamel)
        point = along(site.point, site.normal, s.view === 'whole' ? 0 : -Math.max(0, reach - 0.12))
        if (index === 2 && cursor > 1 && s.view !== 'whole') {
          const path = data.paths[0]
          const reach = clamp(
            (path[0][1] - (5.7 - 13 * fx.flare)) / (path[0][1] - path.at(-1)[1]),
            0,
            0.94,
          )
          point = canalPoint(path, reach)
        }
      }
    }
    if (!point) {
      if (spots.hasChildNodes()) spots.replaceChildren()
      return
    }
    const [x, y] = cam.project(point)
    spots.innerHTML =
      trail +
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="9" stroke="white" stroke-width="3.5" opacity=".72" fill="none"/><circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="9" stroke="' +
      color +
      '" stroke-width="1.8" fill="none"/>'
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  document.addEventListener('keydown', (e) => {
    if (
      e.code === 'Space' &&
      enabled() &&
      !$('dialog[open]') &&
      !$('main.tour') &&
      !e.target.closest('button,select,input,textarea,a')
    ) {
      e.preventDefault()
      if (!e.repeat) toggle()
    }
  })
  return {
    bind,
    close,
    pause,
    seek,
    prepare,
    position,
    manualCamera: () => follow(false),
    get cursor() {
      return cursor
    },
  }
}
