import { frameClock } from './pacing.js'
import { chooseEdition, editionPicker } from './editions.js'
import { advance, newAttempt, progress, treatmentEffect, plansFor } from './treatment.js'
import { anchorsFor } from './instruments.js'
import { taskShot } from './timeline.js'
import { canalNames, rootAngle, sweepAngle, isSweep } from './sites.js'
import { clamp } from './state.js'

const $ = (s) => document.querySelector(s)
const svgNs = 'http://www.w3.org/2000/svg'
function guideElement(tag, attributes) {
  const e = document.createElementNS(svgNs, tag)
  for (const [name, value] of Object.entries(attributes)) e.setAttribute(name, value)
  return e
}
export function createPractice({ s, sites, render, switchView, sync, exit, stop, icon, canalRow }) {
  const main = $('main'),
    coach = $('#coach'),
    spots = $('#spots'),
    guide = $('#guide')
  const cache = new Map()
  let attempt = null,
    undo = [],
    activeSlot = 0,
    holding = false,
    last = 0,
    animation = 0
  let showingBefore = false,
    pointer = null,
    centers = [],
    points = [],
    pressPoint,
    marks = [],
    order,
    key = '',
    guided = true
  const plan = () => plansFor(attempt.edition)[attempt.index]
  const current = () => plan().tasks[attempt.phase]
  const taskValues = () => attempt.values
  const completed = () => !current()
  const channels = () => sites().paths.length
  function aim() {
    if (!attempt) return
    const task = current(),
      site = sites().main
    guided = true
    if (completed()) {
      switchView('anatomy')
      return
    }
    if (
      attempt.index === 5 ||
      attempt.index === 6 ||
      task.kind === 'observe' ||
      ['mirror', 'dam', 'scan', 'bite', 'core', 'debride'].includes(task.tool) ||
      isSweep(task.tool) ||
      ['temporary', 'remove', 'trial', 'cement', 'crown'].includes(task.tool)
    ) {
      const shot = taskShot(attempt.index, attempt.phase, sites(), attempt.edition)
      if (isSweep(task.tool)) shot.yaw = sweepAngle(taskValues()[0]) + 0.64
      switchView(shot.cut < 9.9 ? 'anatomy' : shot.opacity[0] < 0.55 ? 'xray' : 'whole')
      Object.assign(s, shot)
      sync()
      return
    }
    const canal = task.kind === 'canals'
    const top = (task.kind === 'zones' && !sites().front) || ['lamp', 'polish'].includes(task.tool)
    switchView(canal ? 'xray' : top ? 'whole' : 'anatomy')
    if (canal) {
      s.pitch = 0.136
      s.yaw = rootAngle(sites().paths)
      s.zoom = 0.844
      s.pan = [0, 1.62]
      s.opacity = [0.27, 0.23, 0.24, 0.58, 1, 1, 1]
    } else {
      const front = sites().front
      s.yaw = top ? (front ? Math.PI - 0.06 : -0.12) : front ? 1.39 : -0.16
      s.pitch = top ? (front ? 0.366 : task.tool === 'lamp' ? 0.61 : 1.06) : 0.27
      s.zoom = top ? (front ? 2.21 : 1.69) : 1.31
      const [x, y, z] = task.tool === 'spoon' ? [0, 3.64, 0] : site.point
      const sy = Math.sin(s.yaw),
        cy = Math.cos(s.yaw),
        sp = Math.sin(s.pitch),
        cp = Math.cos(s.pitch)
      const height = (y - 1.46) * cp - z * sp * cy - x * sp * sy
      s.pan = [-x * cy + z * sy, height - (top ? 0.1 : 1.01)]
    }
    sync()
  }
  function halt() {
    pointer = null
    pressPoint = null
    holding = false
    cancelAnimationFrame(animation)
    animation = 0
    last = 0
    if (attempt) render()
  }
  function close(save = true) {
    if (!attempt) return
    halt()
    if (save) cache.set(key, { attempt, undo })
    attempt = null
    undo = []
    marks = []
    order = null
    centers = []
    main.classList.remove('working')
    s.action = null
    guide.replaceChildren()
    spots.replaceChildren()
    coach.replaceChildren()
    $('#model').disabled = false
    $('#orbit').disabled = false
    s.rotate = false
  }
  function begin(index, saved = null, reframe = false) {
    const switching = !!attempt
    if (switching) close()
    stop()
    s.rotate = false
    key = [s.tooth, index, s.edition].join('-')
    const cached = cache.get(key)
    // Leaving practice returns to the last completed step. Re-entering
    // there should retain a partly treated canal, even after switching modes.
    // A file import (reframe=false) always takes priority over cached work.
    const resume =
      !saved || (reframe && saved.phase === cached?.attempt.phase && !saved.values.some(Boolean))
    const reuse =
      resume && cached && (switching || plansFor(s.edition)[index].tasks[cached.attempt.phase])
    attempt = reuse ? cached.attempt : saved || newAttempt(index, channels(), 0, s.edition)
    undo = reuse ? cached.undo : []
    $('.left').classList.remove('expanded')
    main.classList.add('working')
    $('#model').disabled = true
    $('#orbit').disabled = true
    drawTask(!saved || reframe)
  }
  function setEdition(edition) {
    if (!attempt || !chooseEdition(s, edition)) return
    begin(attempt.index)
    $('#coach .editionMenu select').focus({ preventScroll: true })
  }
  function updateExercise() {
    const { index, phase, values } = attempt
    s.effect = treatmentEffect(
      index,
      showingBefore ? 0 : phase,
      showingBefore ? [] : values,
      channels(),
      attempt.edition,
    )
    $('#workMeter').value = progress(attempt) * 100
    $('#workPercent').textContent = Math.round(progress(attempt) * 100) + '%'
    if (!completed()) {
      for (const [i, mark] of marks.entries()) {
        const done = values[i] >= 1
        mark.el.classList.toggle('done', done)
        mark.el.classList.toggle('targeted', i === activeSlot && !done)
        mark.el.style.setProperty('--angle', values[i] * 360 + 'deg')
        mark.el.querySelector('b').textContent = done ? '✓' : i + 1
        mark.el.setAttribute('aria-label', mark.name + ' ' + Math.round(values[i] * 100) + '%')
      }
    }
    $('#stepUndo').disabled = !undo.length && !phase && !values.some(Boolean)
  }
  function drawTask(focus = true) {
    halt()
    const { phase, index } = attempt
    const task = current()
    activeSlot = Math.max(
      0,
      taskValues().findIndex((value) => value < 1),
    )
    showingBefore = false
    guided = true
    const observe = task?.kind === 'observe'
    const title = task ? task.title : '练习完成'
    const summary = task ? task.hint : plan().tasks.at(-1).result
    const hint = observe
      ? '可旋转模型观察，读完提示后确认。'
      : task
        ? '在空白处拖动可旋转，按住光点操作。'
        : '切换外观和解剖视图查看治疗效果。'
    coach.innerHTML =
      '<div class="workHead"><span>' +
      icon(task ? 'Drill' : 'Smile') +
      plan().name +
      '</span><button id="leaveWork" title="返回演示">' +
      icon('X') +
      '</button></div>' +
      '<div class="meterLine"><progress id="workMeter" max="100"></progress><output id="workPercent"></output></div>' +
      '<div class="workTitle"><strong id="actionTitle">' +
      title +
      '</strong><span>' +
      s.tooth +
      ' 牙位</span></div>' +
      '<p id="workHint">' +
      summary +
      '</p>' +
      (task
        ? '<div class="workKit"><span>' +
          task.device +
          '</span><span>' +
          task.material +
          '</span></div><p class="workWhy">' +
          task.result +
          '</p>'
        : '') +
      '<ol id="taskList">' +
      plan()
        .tasks.map(
          (item, i) =>
            '<li class="' +
            (i < phase ? 'finished' : i === phase ? 'now' : '') +
            '"><span>' +
            (i < phase ? '✓' : i + 1) +
            '</span>' +
            item.title +
            '</li>',
        )
        .join('') +
      '</ol>' +
      '<div class="steps workActions"><button id="stepUndo">撤销</button>' +
      (observe
        ? '<button class="primary" id="confirmStep">确认并继续</button>'
        : '<button id="recenter">' + (task ? '定位器械' : '对比治疗前') + '</button>') +
      '<button id="restart">重练</button></div>' +
      '<button id="leaveAction">' +
      (task ? '返回分步演示' : '完成并查看结果') +
      '</button><small>' +
      hint +
      '</small>'
    const menu = editionPicker(index, s.edition, setEdition, true)
    $('#leaveWork').before(menu.container)
    const list = $('#taskList')
    const now = list.querySelector('.now') || list.lastElementChild
    now.setAttribute('aria-current', task ? 'step' : 'false')
    list.scrollTop = now.offsetTop - (list.clientHeight - now.offsetHeight) / 2
    const leave = () => {
      const n = index,
        k = phase
      close()
      exit(n, k)
    }
    $('#leaveWork').onclick = leave
    $('#leaveAction').onclick = leave
    $('#restart').onclick = () => {
      undo = []
      attempt = newAttempt(index, channels(), 0, s.edition)
      drawTask()
    }
    $('#stepUndo').onclick = () => {
      attempt =
        undo.pop() ||
        (taskValues().some(Boolean)
          ? newAttempt(index, channels(), phase, s.edition)
          : newAttempt(index, channels(), Math.max(phase - 1, 0), s.edition))
      drawTask()
    }
    if (observe)
      $('#confirmStep').onclick = () => {
        remember()
        apply(1)
      }
    else
      $('#recenter').onclick = () => {
        if (task) {
          aim()
          return
        }
        showingBefore = !showingBefore
        $('#recenter').textContent = showingBefore ? '看治疗后' : '对比治疗前'
        $('#actionTitle').textContent = showingBefore ? '治疗前' : '练习完成'
        updateExercise()
        render()
      }
    guide.replaceChildren()
    spots.replaceChildren()
    marks = []
    order = null
    centers = []
    points = []
    spots.hidden = !task || observe
    guide.toggleAttribute('hidden', !task || observe)
    if (task && !observe) {
      const anchors = anchorsFor(task, sites(), index)
      const names =
        task.kind === 'canals'
          ? canalNames(s.tooth)
          : task.kind === 'zones'
            ? ['左区', '中区', '右区']
            : [task.title]
      marks = anchors.map((point, i) => {
        const name = names[i]
        const el = document.createElement('button')
        el.className = 'target'
        el.dataset.slot = i
        el.innerHTML = '<b></b>' + (task.kind === 'canals' ? '<span>' + name + '</span>' : '')
        el.onpointerdown = (e) => press(e, i)
        el.onpointermove = move
        el.onpointerup =
          el.onpointercancel =
          el.onlostpointercapture =
            (e) => {
              if (e.pointerId === pointer) halt()
            }
        el.onpointerenter = () => {
          if (pointer === null && taskValues()[i] < 1) {
            activeSlot = i
            updateExercise()
            render()
          }
        }
        el.onclick = (e) => {
          if (e.detail === 0 && attempt && taskValues()[i] < 1) {
            remember()
            activeSlot = i
            apply(0.255)
          }
        }
        spots.append(el)
        const line = guideElement('line', {
          'stroke-width': 1.4,
          'stroke-opacity': 0.82,
          stroke: '#267dec',
          'stroke-linecap': 'round',
        })
        const dot = guideElement('circle', {
          r: 3.7,
          stroke: '#fff',
          'stroke-width': 1.8,
          fill: '#2479ed',
        })
        const path = guideElement('polyline', {
          'stroke-width': 2.1,
          stroke: '#366c9b',
          'stroke-opacity': 0.84,
          'stroke-dasharray': '4 4',
          fill: 'none',
        })
        guide.append(path, line, dot)
        return { el, name, point, line, dot, path }
      })
    }
    updateExercise()
    if (focus) aim()
    render()
  }
  function remember() {
    if (undo.at(-1) !== attempt) undo.push(attempt)
    if (undo.length > 160) undo.shift()
  }
  function apply(amount) {
    const prev = attempt
    if (isSweep(current()?.tool) && s.view === 'whole') {
      const now = taskValues()[0]
      s.yaw += sweepAngle(Math.min(1, now + amount)) - sweepAngle(now)
    }
    attempt = advance(attempt, activeSlot, amount, channels())
    if (attempt.phase !== prev.phase) {
      drawTask()
      return
    }
    updateExercise()
    render()
  }
  const due = frameClock()
  function animate(t) {
    if (pointer === null || !current()) return
    if (!due(t)) {
      animation = requestAnimationFrame(animate)
      return
    }
    const elapsed = last ? Math.min(210, t - last) : 0
    last = t
    if (holding && elapsed > 0 && taskValues()[activeSlot] < 1) apply(elapsed / current().ms)
    if (pointer !== null) animation = requestAnimationFrame(animate)
  }
  function press(e, i) {
    e.preventDefault()
    if (pointer !== null || e.button !== 0 || !attempt || taskValues()[i] >= 1) return
    remember()
    activeSlot = i
    holding = true
    pointer = e.pointerId
    if (s.effect.oral) pressPoint = points[i]
    e.currentTarget.setPointerCapture(pointer)
    last = performance.now()
    apply(0.115)
    if (pointer !== null) animation = requestAnimationFrame(animate)
  }
  function move(e) {
    if (pointer !== e.pointerId) return
    const rect = spots.getBoundingClientRect()
    const distance = ([x, y]) => Math.hypot(e.clientX - rect.x - x, e.clientY - rect.y - y)
    const distances = centers.map((c, i) =>
      Math.min(distance(c), distance(points[i]), pressPoint ? distance(pressPoint) : Infinity),
    )
    const shortest = Math.min(...distances)
    holding = shortest < 38
    if (holding) activeSlot = distances.indexOf(shortest)
    updateExercise()
    render()
  }
  function prepare() {
    if (!attempt) return
    const task = current()
    const observe = task?.kind === 'observe'
    guided = observe || (!!task && s.view !== 'explode' && s.view !== 'section')
    s.action =
      guided && !observe
        ? {
            task,
            slot: activeSlot,
            down: holding,
            value: taskValues()[activeSlot],
            index: attempt.index,
            overlay: s.view !== 'whole',
          }
        : null
    if (task) {
      const hint = guided ? task.hint : '正在检查内部结构。点「定位器械」继续操作。'
      if ($('#workHint').textContent !== hint) $('#workHint').textContent = hint
      return {
        index: attempt.index,
        section: attempt.phase + 1,
        task,
        slot: activeSlot,
        n: marks.length,
        title: task.title,
        description: task.result,
        spot: marks.length > 1 ? marks[activeSlot].name : '',
        action: s.action,
        effect: s.effect,
        value: taskValues()[activeSlot],
        practice: true,
        point: marks[activeSlot]?.point,
      }
    }
  }
  function position(cam, note) {
    if (!attempt) return
    spots.hidden = !guided || !marks.length
    guide.toggleAttribute('hidden', spots.hidden)
    if (spots.hidden) return
    const w = spots.clientWidth,
      h = spots.clientHeight
    const actual = marks.map((m) => cam.project(m.point))
    // Keep the numbered handle steady under the finger, but route the tip
    // to the current treatment site, including after pausing mid-stroke.
    points = s.effect.oral && cam.contact ? [cam.project(cam.contact)] : actual
    // Keep each button on its initial side while rotating. Its endpoint
    // follows the projected anatomy even when two roots cross in projection.
    order ??= actual.map((_, i) => i).sort((a, b) => actual[a][0] - actual[b][0])
    const bounds = spots.getBoundingClientRect()
    const leftLimit =
      innerWidth > 940 ? Math.max(36, coach.getBoundingClientRect().right - bounds.left + 50) : 34
    const rightLimit = note && !note.bottom ? note.x - 33 : w - (innerWidth > 940 ? 104 : 35)
    const bottomLimit = Math.max(70, h - (s.framePadding?.[3] || 0) - 43)
    centers = marks.map(({ el, line, dot, path }, i) => {
      const [x, y] = points[i]
      let u = x,
        b = y
      if (current().kind === 'canals') {
        const linePoints = sites()
          .paths[i].slice(2)
          .map((p) => cam.project(p).join(','))
          .join(' ')
        path.setAttribute('points', linePoints)
        path.style.visibility = s.view === 'xray' ? 'visible' : 'hidden'
        const rank = order.indexOf(i),
          left = rank < Math.ceil(order.length * 0.5)
        u = clamp(
          cam.project([0, 0, 0])[0] +
            (left ? -1 : 1) * (sites().profile.radii[0] * cam.unit + 0.086 * w),
          leftLimit,
          rightLimit,
        )
        if (canalRow) {
          const split = Math.ceil(order.length / 2)
          const side = left ? order.slice(0, split) : order.slice(split)
          b = canalRow(side, i, actual, bottomLimit)
        } else {
          const branch = left ? rank : order.length - 1 - rank
          b = y + (branch === 0 ? -32 : 43)
        }
      } else if (current().kind === 'zones') {
        u =
          actual[1][0] +
          (order.indexOf(i) - 1) * Math.max(51, Math.abs(actual[2][0] - actual[0][0]) * 0.5)
        b = y + 53
      } else {
        u = actual[i][0] - 78
        b = actual[i][1] + 49
      }
      u = clamp(u, leftLimit, rightLimit)
      b = clamp(b, 30, bottomLimit)
      el.style.left = u + 'px'
      el.style.top = b + 'px'
      el.hidden = x < 0 || x > w || y < 0 || y > h
      line.style.display = dot.style.display = el.hidden ? 'none' : ''
      for (const [name, value] of Object.entries({ x1: x, y1: y, x2: u, y2: b }))
        line.setAttribute(name, value)
      dot.setAttribute('cx', x)
      dot.setAttribute('cy', y)
      const color = taskValues()[i] >= 1 ? '#0db498' : '#2479ed'
      dot.setAttribute('fill', color)
      line.setAttribute('stroke', color)
      return [u, b]
    })
  }
  // Touching the anatomical endpoint works as well as its larger numbered handle.
  const canvas = $('#viewport canvas')
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!attempt || !guided || !current() || e.button !== 0 || e.shiftKey || pointer !== null)
        return
      const gaps = points.map(([x, y]) => Math.hypot(e.offsetX - x, e.offsetY - y))
      const best = Math.min(...gaps)
      if (best > (e.pointerType === 'touch' ? 26 : 17)) return
      const slot = gaps.indexOf(best)
      if (attempt.values[slot] >= 1) return
      e.stopImmediatePropagation()
      press(e, slot)
    },
    true,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId === pointer) {
        e.stopImmediatePropagation()
        move(e)
      }
    },
    true,
  )
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(
      event,
      (e) => {
        if (e.pointerId === pointer) halt()
      },
      true,
    )
  }
  window.addEventListener('blur', halt)
  window.addEventListener('keydown', (e) => {
    if (attempt && e.key === 'Escape' && !$('dialog[open]') && !main.classList.contains('tour'))
      $('#leaveWork').click()
  })
  return {
    begin,
    setEdition,
    close,
    prepare,
    position,
    halt,
    get active() {
      return !!attempt
    },
    get attempt() {
      return attempt
    },
    get status() {
      if (!attempt) return null
      const { phase, values } = attempt
      return {
        phase,
        edition: s.edition,
        values,
        guided,
        showingBefore,
        progress: progress(attempt),
        canUndo: !!(undo.length || phase || values.some(Boolean)),
        spot: marks.length > 1 ? marks[activeSlot].name : '',
      }
    },
  }
}
