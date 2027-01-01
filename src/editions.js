import { plansFor } from './treatment.js'

const storageKey = 'dental-studio.procedure.edition'
export const editions = [
  ['simple', '简化版'],
  ['full', '完整版'],
]

export function preferredEdition() {
  try {
    return localStorage.getItem(storageKey) === 'simple' ? 'simple' : 'full'
  } catch {
    return 'full'
  }
}

// Files opened offline may not have storage access. The active selection
// still lives on the studio and travels with its saved demonstration.
export function chooseEdition(state, edition) {
  if (edition === state.edition || !editions.some(([id]) => id === edition)) return false
  state.edition = edition
  try {
    localStorage.setItem(storageKey, edition)
  } catch {
    // Preferences are optional.
  }
  return true
}

export function editionPicker(index, edition, change, compact = false) {
  const container = document.createElement(compact ? 'label' : 'div')
  container.className = compact ? 'editionMenu' : 'editionTabs'
  const control = compact ? document.createElement('select') : container
  if (!compact) control.setAttribute('role', 'radiogroup')
  control.setAttribute('aria-label', '流程版本')
  const caption = document.createElement('span')
  if (compact) {
    caption.setAttribute('aria-hidden', 'true')
    container.append(caption, control)
  }
  for (const [id, name] of editions) {
    const detail = name + ' · ' + plansFor(id)[index].tasks.length + ' 步'
    if (compact) {
      control.add(new Option(detail, id))
    } else {
      const label = document.createElement('label')
      const radio = document.createElement('input')
      radio.type = 'radio'
      radio.name = 'procedureEdition'
      radio.value = id
      radio.setAttribute('aria-label', detail)
      label.title = detail
      label.append(radio, name)
      container.append(label)
    }
  }
  const sync = (value) => {
    if (compact) {
      control.value = value
      caption.textContent = editions.find(([id]) => id === value)[1]
      container.title = control.selectedOptions[0].label
    } else {
      for (const radio of control.querySelectorAll('input')) radio.checked = radio.value === value
    }
  }
  sync(edition)
  control.onchange = (event) => change(event.target.value)
  return { container, sync }
}
