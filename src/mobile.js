// Use the same controls and model state on both sides of a rotation.
// The bottom sheet never intercepts pointer capture on the 3D canvas.
export function mobileControls(render) {
  const $ = (s) => document.querySelector(s)
  const main = $('main'),
    header = $('header'),
    panel = $('.left'),
    tooth = $('.model')
  const grab = document.createElement('div')
  grab.className = 'sheetGrab'
  grab.setAttribute('aria-hidden', 'true')
  panel.prepend(grab)
  const handle = $('#drawer'),
    more = $('#moreActions'),
    actions = $('.actions')
  const handheld = matchMedia('(max-width:940px), (max-height:585px)')
  const side = matchMedia('(max-height:585px) and (min-width:460px) and (orientation:landscape)')
  const setMenu = (open) => more.setAttribute('aria-expanded', String(open))
  more.onclick = () => setMenu(more.getAttribute('aria-expanded') !== 'true')
  actions.addEventListener('click', () => setMenu(false))
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#moreActions,.actions') && more.getAttribute('aria-expanded') === 'true')
      setMenu(false)
  })
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    if (more.getAttribute('aria-expanded') === 'true') {
      setMenu(false)
      more.focus()
    } else if (!document.querySelector('dialog[open]')) panel.classList.remove('expanded')
  })
  const sizes = () => {
    if (!handheld.matches) return
    const tray = main.classList.contains('working') ? $('#coach') : panel
    for (const [name, value] of [
      ['--tray', tray.offsetHeight],
      ['--controls', $('.dock').offsetHeight],
    ]) {
      const size = value + 'px'
      if (main.style.getPropertyValue(name) !== size) main.style.setProperty(name, size)
    }
  }
  const observer = new ResizeObserver(sizes)
  for (const el of [panel, $('#coach'), $('.dock')]) observer.observe(el)
  function refresh(reset = false) {
    if (!handheld.matches) return
    const expanded = panel.classList.contains('expanded')
    handle.setAttribute('aria-expanded', String(expanded))
    const lesson = $('#lesson')
    const structure = lesson.hidden
    const hint = structure
      ? expanded
        ? '收起'
        : '展开查看'
      : expanded
        ? '收起'
        : lesson.classList.contains('timeline')
          ? '步骤'
          : '工具'
    $('#sheetHint').textContent = hint
    handle.setAttribute(
      'aria-label',
      (expanded ? '收起' : '展开') + (structure ? '组织图层' : '演示控制'),
    )
    handle.setAttribute('aria-controls', structure ? 'layers' : 'lesson')
    if (reset) {
      lesson.scrollTop = 0
      const active = lesson.querySelector('.cases .active')
      if (active) {
        const strip = active.parentElement
        const start = active.getBoundingClientRect().left - strip.getBoundingClientRect().left
        strip.scrollLeft += start - (strip.clientWidth - active.clientWidth) / 2
      }
    }
    sizes()
  }
  function layout() {
    document.documentElement.classList.toggle('handheld', handheld.matches)
    document.documentElement.classList.toggle('sideways', side.matches)
    setMenu(false)
    panel.classList.remove('expanded')
    if (handheld.matches) {
      header.insertBefore(tooth, $('#modules'))
      panel.prepend(handle)
    } else {
      panel.prepend(tooth)
      main.insertBefore(handle, $('#status'))
      main.style.removeProperty('--tray')
      main.style.removeProperty('--controls')
    }
    refresh(true)
    render()
  }
  let press = null,
    swiped = false
  const expand = (open) => {
    panel.classList.toggle('expanded', open)
    refresh(true)
  }
  for (const control of [handle, grab]) {
    control.addEventListener('pointerdown', (e) => {
      press = e.clientY
      swiped = false
      control.setPointerCapture(e.pointerId)
    })
    control.addEventListener('pointerup', (e) => {
      if (press !== null && Math.abs(press - e.clientY) > 14) {
        swiped = true
        expand(press > e.clientY)
      }
      press = null
    })
    control.addEventListener('pointercancel', () => {
      press = null
      swiped = false
    })
    control.onclick = (e) => {
      if (!swiped || !e.detail) expand(!panel.classList.contains('expanded'))
      swiped = false
    }
  }
  new MutationObserver(() => refresh()).observe(panel, {
    attributes: true,
    attributeFilter: ['class'],
  })
  new MutationObserver(() => {
    refresh()
    render()
  }).observe(main, { attributes: true, attributeFilter: ['class'] })
  handheld.addEventListener('change', layout)
  side.addEventListener('change', layout)
  layout()
  return { refresh }
}
