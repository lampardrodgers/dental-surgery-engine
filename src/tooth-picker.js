import { createAtlas } from './arch.js'
import { fdiCodes, info, modelKey, quadrants, toothFeatures } from './dentition.js'

const $ = (selector) => document.querySelector(selector)
const layoutKey = 'dental-studio.toothPicker.layout'

function preferredLayout() {
  try {
    if (localStorage.getItem(layoutKey) === 'list') return 'list'
  } catch {
    // A local HTML file may not have access to persistent storage.
  }
  return 'map'
}

export function updateToothTitle(state) {
  const id = state.worn ? 'CT' : state.tooth
  const name = state.worn ? '三根磨牙标本' : info(id).name
  $('#modelNumber').textContent = id
  $('#modelName').textContent = name
  $('#model').value = modelKey(state)
  $('#model').setAttribute('aria-label', '选择牙位，当前 ' + id + ' ' + name)
}

function toothList(choose) {
  const input = $('#toothQuery')
  const zones = $('#quadrants')
  const results = $('#toothResults')
  let quadrant, current
  const rows = fdiCodes.map((code) => {
    const d = info(code)
    const alias = d.index === 8 ? '智齿' : ''
    return {
      id: code,
      zone: d.zone,
      name: d.name,
      detail: toothFeatures(d).join(' · '),
      key: modelKey({ tooth: code }),
      search: code + d.name + alias,
    }
  })
  rows.push({
    id: 'CT',
    name: '三根磨牙标本',
    search: '显微ct三根磨牙标本',
    detail: '显微 CT · 切换至结构探索',
    key: 'scan',
  })
  for (const row of rows) {
    const button = document.createElement('button')
    button.dataset.tooth = row.key
    button.innerHTML = '<span class="toothBadge"></span><span><b></b><small></small></span>'
    button.firstChild.textContent = row.id
    button.querySelector('b').textContent = row.name
    button.querySelector('small').textContent = row.detail
    button.onclick = () => choose(row.key)
    row.button = button
    results.append(button)
  }
  function filter() {
    const query = input.value.replace(/\s/g, '').toLowerCase()
    for (const b of zones.children)
      b.setAttribute('aria-pressed', !query && Number(b.dataset.zone) === quadrant)
    let count = 0
    for (const row of rows) {
      const visible = query ? row.search.includes(query) : !row.zone || row.zone === quadrant
      row.button.hidden = !visible
      row.button.setAttribute('aria-current', String(row.id === current))
      if (visible) count++
    }
    results.scrollTop = 0
    $('#toothListNote').textContent = query
      ? count
        ? '找到 ' + count + ' 项'
        : '未找到匹配的牙位，请试试牙号或名称'
      : 'FDI 编号按患者自身左右标记'
  }
  for (const [id, name] of quadrants.entries()) {
    if (!id) continue
    const b = document.createElement('button')
    b.dataset.zone = id
    b.textContent = name
    b.onclick = () => {
      input.value = ''
      quadrant = id
      filter()
    }
    zones.append(b)
  }
  input.oninput = filter
  return (selected, reset) => {
    if (reset || current !== selected) {
      input.value = ''
      quadrant = selected === 'CT' ? 3 : Math.floor(selected / 10)
      current = selected
      filter()
    }
  }
}

// Share the 3D viewer with SwiftUI. On iOS the segmented picker, search,
// persistence and list use native controls outside the web view.
export function toothPicker({ state, choose, stop, notice, nativeArch }) {
  const dialog = $('#atlas')
  let pending, selected
  function map() {
    pending ??= createAtlas(
      (code, view) => choose(modelKey({ tooth: code }), view),
      nativeArch ??
        ((arch) => {
          selected = arch.current
        }),
    ).catch((error) => {
      pending = null
      throw error
    })
    return pending
  }
  if (nativeArch)
    return async () => {
      try {
        const show = await map()
        show(state.tooth)
      } catch (error) {
        notice(error.message)
      }
    }

  const tabs = dialog.querySelectorAll('[data-picker]')
  const loading = $('#pickerLoading')
  const list = toothList(choose)
  let preferred = preferredLayout()
  let layout, newMap, newList
  async function display(next) {
    layout = next
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.picker === next))
    $('#toothList').hidden = next !== 'list'
    $('#toothMap').hidden = next !== 'map' || newMap
    loading.hidden = next !== 'map' || !newMap
    dialog.scrollTop = 0
    if (next === 'list') {
      list(selected, newList)
      newList = false
    } else if (newMap) {
      try {
        const show = await map()
        // Loading the geometry must never reopen a dismissed picker,
        // interrupt a search or reset the user's camera on a tab switch.
        if (!dialog.open || layout !== 'map' || !newMap) return
        newMap = false
        loading.hidden = true
        $('#toothMap').hidden = false
        show(state.tooth)
      } catch {
        if (dialog.open && layout === 'map') {
          display('list')
          $('#toothListNote').textContent = '牙位图载入失败，可在列表选牙或重试'
        }
      }
    }
  }
  for (const tab of tabs)
    tab.onclick = () => {
      preferred = tab.dataset.picker
      try {
        localStorage.setItem(layoutKey, preferred)
      } catch {
        // Keep the selection for the rest of this session.
      }
      display(preferred)
    }
  $('#atlasClose').onclick = () => dialog.close()
  return () => {
    stop()
    selected = state.worn ? 'CT' : state.tooth
    newMap = newList = true
    $('#goTooth span').textContent = state.module ? '用于演示' : '查看这颗牙'
    display(preferred)
    dialog.showModal()
    dialog.querySelector('[data-picker][aria-pressed=true]').focus({ preventScroll: true })
  }
}
