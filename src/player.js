import { frameClock } from './pacing.js'
import { clamp } from './state.js'
import { lessonsFor } from './cases.js'
import { plansFor, newAttempt } from './treatment.js'
import { chooseEdition, editionPicker, preferredEdition } from './editions.js'
import { cueStart, equivalentStep, lessonCamera, sampleLesson, track } from './timeline.js'
import { callouts } from './callouts.js'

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
function chapterMenu(plan) {
  const label = document.createElement('label')
  label.className = 'chapterMenu'
  label.textContent = '目录'
  const select = document.createElement('select')
  select.id = 'chapterJump'
  select.setAttribute('aria-label', '按章节跳到步骤开头')
  select.add(new Option(plan.first[0], 0))
  let group
  for (const [i, task] of plan.tasks.entries()) {
    if (group?.label !== task.group) {
      group = document.createElement('optgroup')
      group.label = task.group
      select.append(group)
    }
    group.append(new Option(i + 1 + ' · ' + task.title, i + 1))
  }
  label.append(select)
  return label
}

export function makePlayer({ s, sites, render, svg, slider, begin, statusLeader }) {
  s.edition = preferredEdition()
  let tabs, menu, swap
  let line,
    course,
    index = 0,
    module = '',
    name = '',
    cursor = 0,
    playing = false,
    run = 0,
    scrubbing = false,
    frame = 0,
    last = 0
  let speed = 1,
    goal = null,
    wantsFollow = false,
    before = false,
    sample = null
  const clinic = () => module === 'procedure'
  const enabled = () => !!line && s.module === module && !$('main.working')
  const note = callouts(s, render, statusLeader)
  const due = frameClock()
  // A collapsed phone tray has zero width until expansion or rotation.
  // Only scroll this rail, never the surrounding panel or the document.
  function revealStep() {
    const row = $('#chapters')
    if (!row?.clientWidth) return
    const active = row.querySelector('[aria-current]')
    const menu = row.querySelector('.chapterMenu')
    if (!active || !menu) return
    const start = active.offsetLeft - menu.offsetWidth - 4
    if (
      start < row.scrollLeft ||
      active.offsetLeft + active.offsetWidth > row.scrollLeft + row.clientWidth
    )
      row.scrollLeft = Math.max(0, start - 40)
  }
  const railSize = new ResizeObserver(revealStep)
  let cueKey = ''
  function scrubMode(value) {
    if (value) pause()
    if (scrubbing === value) return
    scrubbing = value
    if (!value) render()
  }
  function pause() {
    if (playing) render()
    playing = false
    cancelAnimationFrame(frame)
    frame = 0
    if (line) syncPlay()
  }
  function close() {
    scrubbing = false
    railSize.disconnect()
    pause()
    line = null
    tabs = menu = swap = null
    cursor = 0
    s.action = null
    sample = null
    note.close()
    cueKey = ''
  }
  function follow(v) {
    if (!enabled() || !clinic()) return
    wantsFollow = v
    if (sample) sample.following = v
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
    if ($('#viewport').className === s.view) return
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
  function status(label, stage, { spot, slot, n } = {}) {
    set($('#miniCase'), label)
    set($('#miniStage'), stage)
    set($('#miniSpot'), spot ? '· ' + spot + ' ' + (slot + 1) + '/' + n : '')
  }
  function updateCue() {
    const { task, title, description, section, spot, slot, n, values } = sample
    const isOp = clinic()
    const phase = isOp ? section + ' / ' + line.last : Math.round((cursor / line.last) * 100) + '%'
    // Only progress and the active meter change on every frame.
    const key = [
      phase,
      title,
      slot,
      spot,
      before,
      playing,
      Math.floor(cursor),
      cursor === 0,
      cursor === line.last,
    ].join('|')
    if (cueKey !== key) {
      cueKey = key
      note.cue(module, name, sample, phase, before, task ? materialTitle(task.tool) : null)
      set($('#topic'), title)
      set($('#description'), description)
      set($('#count'), before ? '对照' : phase)
      const crumb = before ? (isOp ? '治疗前' : '健康对照') : title
      status(name, crumb, sample)
      if (isOp) {
        const intro = line.plan.tasks[0]
        const object = ['temporary', 'remove', 'trial', 'cement', 'crown'].includes(task?.tool)
        set(
          $('#deviceTitle'),
          object
            ? '修复体'
            : task?.kind === 'observe'
              ? '观察对象'
              : task
                ? '使用器械'
                : '检查准备',
        )
        set($('#device'), task?.device || intro.device)
        set($('#material'), task?.material || intro.material)
        set($('#supplyTitle'), task ? materialTitle(task.tool) : '首先观察')
        $('#supplies').classList.toggle('intro', !task)
      }
      $('#back').disabled = cursor <= 0
      $('#next').disabled = cursor >= line.last
      const compare = $('#compare')
      compare.disabled = cursor <= 0
      compare.setAttribute('aria-pressed', String(before))
      set(
        compare.querySelector('span'),
        before ? '返回当前画面' : isOp ? '对比治疗前' : '对比健康牙',
      )
      for (const button of document.querySelectorAll('[data-point]')) {
        const k = +button.dataset.point
        button.classList.toggle('passed', k <= cursor)
        button.classList.toggle('current', k === section)
        if (k === section) button.setAttribute('aria-current', 'step')
        else button.removeAttribute('aria-current')
      }
      if (isOp) {
        const jump = $('#chapterJump')
        if (jump.value !== String(section) || section === 0) {
          jump.value = String(section)
          revealStep()
        }
      }
      syncPlay()
    }
    if (isOp) {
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
        const state = v === 1 ? 'done' : i === slot ? 'now' : ''
        if (meter.className !== state) meter.className = state
        meter.style.setProperty('--part', 100 * v + '%')
      })
    }
    const time = line.timeAt(cursor)
    slider($('#timeline'), time)
    const label = readable(time) + ' ' + title
    if ($('#timeline').getAttribute('aria-valuetext') !== label)
      $('#timeline').setAttribute('aria-valuetext', label)
    set($('#elapsed'), readable(time) + ' / ' + readable(line.total))
  }
  function materialTitle(tool) {
    if (['release', 'loosen', 'extract', 'expose', 'osteotomy'].includes(tool)) return '处理对象'
    if (
      [
        'verifySite',
        'inspectSocket',
        'aftercare',
        'healSocket',
        'implantPlan',
        'woundCheck',
        'integrate',
        'implantReview',
      ].includes(tool)
    )
      return '核对要点'
    if (tool === 'implantScan') return '记录内容'
    if (tool === 'rinseSocket') return '冲洗用液'
    if (tool === 'gauze') return '观察重点'
    if (['bur', 'spoon', 'file'].includes(tool)) return '处理对象'
    if (
      [
        'review',
        'follow',
        'verify',
        'exam',
        'lab',
        'register',
        'comfort',
        'hygiene',
        'home',
        'maintenance',
      ].includes(tool)
    )
      return '核对要点'
    if (
      ['probe', 'locate', 'glide', 'measure', 'mirror', 'scan', 'debride', 'margin'].includes(tool)
    )
      return '观察重点'
    if (['wash', 'spray', 'scaler'].includes(tool)) return '冲洗用液'
    return '本例材料'
  }
  function display() {
    if (!line) return
    sample = sampleLesson(module, index, before ? 0 : cursor, sites(), line)
    if (wantsFollow && !before) pose()
    sample.following = wantsFollow
    s.effect = sample.effect
    s.action = s.view === 'explode' ? null : sample.action
    updateCue()
    render()
  }
  function seek(pos) {
    pause()
    if (!line) return
    before = false
    swap = null
    cursor = clamp(pos, 0, line.last)
    display()
  }
  function animate(now) {
    if (!enabled() || !playing) return
    if (!due(now)) {
      frame = requestAnimationFrame(animate)
      return
    }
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
    swap = null
    goal = target
    if (target === null && cursor >= line.last) cursor = 0
    if (target !== null && reduce()) {
      seek(target)
      return
    }
    scrubbing = false
    playing = true
    run++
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
  function buildChapters() {
    const rail = $('#chapters')
    rail.classList.toggle('conditions', !clinic())
    $('#timeline').max = line.total
    rail.replaceChildren(
      ...course.stages.map(([title], i) => {
        const button = document.createElement('button')
        button.dataset.point = i
        button.title = '查看' + title
        button.setAttribute('aria-label', button.title)
        button.textContent = clinic() ? i || '始' : landmarks[index][i]
        return button
      }),
    )
    if (!clinic()) return
    const jump = chapterMenu(line.plan)
    rail.prepend(jump)
    jump.querySelector('select').onchange = (e) =>
      seek(cueStart(index, Number(e.target.value), line))
  }

  function setEdition(edition) {
    if (!enabled() || !clinic() || !chooseEdition(s, edition)) return
    pause()
    const next = track(module, index, sites().paths.length, edition)
    // Many introductory checks have no short equivalent. A round trip
    // without scrubbing or playing always restores the precise prior frame.
    const target = swap ?? equivalentStep(index, cursor, line, next)
    swap = cursor
    cursor = target
    line = next
    course = lessonsFor(module, edition)[index]
    before = false
    cueKey = ''
    tabs.sync(edition)
    menu.sync(edition)
    buildChapters()
    display()
    revealStep()
  }

  function bind(which, label, autoplay) {
    close()
    module = s.module
    index = which
    name = label
    course = lessonsFor(module, s.edition)[which]
    if (course.manual) return
    line = track(module, index, sites().paths.length, s.edition)
    before = false
    wantsFollow = clinic()
    const panel = $('#lesson')
    const actions = clinic()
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
        '<div id="seekLine"><input id="timeline" type="range" min="0" step="1" aria-label="连续演示进度"></div>' +
        '<div id="chapters"></div>' +
        '<div class="steps"><button id="back">上一步</button><button id="play" class="primary">播放</button><button id="next">下一步</button></div>' +
        '<button id="compare">' +
        svg('ArrowLeftRight') +
        '<span></span></button>' +
        (actions
          ? '<button id="startPractice" class="primary">' + svg('Drill') + '动手练习</button>'
          : '') +
        '<small>本例仅供学习，实际治疗由牙医个别评估。</small>',
    )
    buildChapters()
    if (clinic()) {
      tabs = editionPicker(index, s.edition, setEdition)
      menu = editionPicker(index, s.edition, setEdition, true)
      panel.querySelector('.head').append(tabs.container)
      panel.querySelector('.playerTime').prepend(menu.container)
      railSize.observe($('#chapters'))
    }
    $('#rate').value = String(speed)
    $('#rate').onchange = (e) => setRate(Number(e.target.value))
    const thumb = $('#timeline')
    thumb.onpointerdown = (event) => {
      thumb.setPointerCapture(event.pointerId)
      scrubMode(true)
    }
    thumb.onlostpointercapture = () => scrubMode(false)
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
    if (actions) $('#startPractice').onclick = startPractice
    seek(0)
    if (autoplay && !clinic() && !reduce()) play()
  }
  function setRate(value) {
    speed = value
  }
  function startPractice() {
    if (!enabled() || !clinic() || !line.plan) return
    const inProgress = !before && cursor > 0 && cursor < line.last
    const attempt = inProgress
      ? sample.attempt || newAttempt(index, sites().paths.length, Math.floor(cursor), s.edition)
      : null
    begin(index, attempt)
  }
  let displayed = null
  function prepare(exercise, lastCut) {
    if (exercise) {
      displayed = exercise
      const plan = plansFor(s.edition)[exercise.index]
      const phase = exercise.section + ' / ' + plan.tasks.length
      status(plan.name, exercise.title, exercise)
      note.cue('procedure', plan.name, exercise, phase, false, materialTitle(exercise.task.tool))
    } else if (s.module && s.effect?.manual) {
      const continuous = $('#dragBur').getAttribute('aria-pressed') === 'true'
      status('', continuous ? '按住牙体拖动牙钻' : '点击牙体去除 · 拖动旋转')
      displayed = {
        title: continuous ? '连续牙钻' : '自由去除',
        description: $('#description').textContent,
        action: s.action,
        effect: s.effect,
        point: lastCut,
        index: 2,
      }
      note.cue(
        'procedure',
        '半径 ' + $('#size').textContent,
        displayed,
        $('#count').textContent,
        false,
      )
    } else if (enabled() && sample) {
      displayed = sample
      s.action = s.view === 'explode' || s.view === 'section' ? null : sample.action
    } else {
      displayed = null
      if ($('main.working')) status('', $('#actionTitle').textContent)
    }
    note.prepare(!!displayed)
  }
  function position(cam) {
    if (displayed) note.position(cam, sites(), s.module, displayed.index ?? index, displayed)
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
    restoreEdition: (edition) => chooseEdition(s, edition),
    close,
    pause,
    toggle,
    compare,
    startPractice,
    setRate,
    setEdition,
    cue: (section) => {
      if (!enabled() || !Number.isInteger(section) || section < 0 || section > line.last) return
      seek(clinic() ? cueStart(index, section, line) : section)
    },
    toggleFollow: () => follow(!wantsFollow),
    step: (direction) => {
      if (!enabled()) return
      play(
        direction < 0
          ? Math.max(0, Math.ceil(cursor) - 1)
          : Math.min(line.last, Math.floor(cursor) + 1),
      )
    },
    scrub: (time) => line && seek(line.positionAt(time)),
    get playback() {
      if (!enabled() || !sample) return null
      const { title, description, spot, slot, n, section, values, task } = sample
      const device = task || line.plan?.tasks[0]
      return {
        title,
        description,
        section,
        edition: line.edition,
        playing,
        speed,
        before,
        follows: wantsFollow,
        elapsed: line.timeAt(cursor),
        duration: line.total,
        spot: spot ? spot + ' ' + (slot + 1) + '/' + n : '',
        values: values || [],
        device: device?.device || '',
        material: device?.material || '',
        supply: task ? materialTitle(task.tool) : '首先观察',
      }
    },
    seek,
    prepare,
    position,
    scrubMode,
    // A fresh play, a chapter jump or a seek cannot reuse an incremental
    // disease frame from a previous run, even at the same camera pose.
    get playbackRun() {
      return playing && goal === null ? run : 0
    },
    get inMotion() {
      return playing || scrubbing
    },
    get noteFrame() {
      return note.frame
    },
    manualCamera: () => {
      if (wantsFollow) follow(false)
    },
    get cursor() {
      return cursor
    },
  }
}
