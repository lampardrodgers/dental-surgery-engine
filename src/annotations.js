import { describeFeature, features } from './features.js'
import { capLift, ceramicLift, fixtureLift, postLift } from './oral-motion.js'
import { along, canalPoint, focus } from './sites.js'

// Legend colors describe the current demonstration, including material that
// has replaced an original tissue. A missing anchor denotes a distributed area.
export function annotations(s, sites) {
  const fx = s.effect || {}
  const site = focus(sites, fx)
  const entries = []
  const inside = s.view === 'anatomy' || s.view === 'xray'
  const depth = (t) => along(site.point, site.normal, inside ? -t : 0)
  const add = (name, tone, point) => entries.push({ name, tone, point })
  const inCanal = (values, name, color) => {
    const i = values?.findIndex((x) => x > 0)
    if (i >= 0) add(name, color, canalPoint(sites.paths[i], 0.54))
    return i >= 0
  }
  if (fx.oral) {
    const include = (id) => {
      const [name, tone] = describeFeature(id, fx)
      add(name, tone)
    }
    include(features.GUM)
    const showInside = inside || s.view === 'section' || s.view === 'explode'
    if (fx.oral === 'extraction') {
      if (fx.extract < 0.72) include(0)
      else if (fx.clot > 0.08 && fx.healing < 0.93) include(features.CLOT)
      else if (fx.healing < 0.9) include(features.SOCKET)
    } else {
      const parts = implantParts(fx)
      if (parts.crown) include(features.CERAMIC)
      if (parts.abutment && (!parts.crown || showInside)) include(parts.abutment)
      if (parts.fixture && (showInside || !parts.abutment)) include(features.FIXTURE)
      else if (!parts.fixture && fx.socket > 0.01) include(features.BED)
    }
    if (
      s.view === 'section' ||
      s.view === 'anatomy' ||
      s.view === 'explode' ||
      (fx.expose > 0.1 && !fx.cap)
    )
      include(features.BONE)
    return entries
  }
  if (fx.gum) {
    if (fx.calculus) add('牙石', '#c89947')
    if (fx.subgingival && (s.view === 'section' || s.view === 'anatomy')) add('龈下牙石', '#995431')
    add(
      fx.gum > 1 && fx.gum < 3 ? '红肿牙龈' : '牙龈',
      fx.gum > 1 && fx.gum < 3 ? '#ef465c' : '#fe94ae',
    )
    if (s.view === 'section' || s.view === 'anatomy') add('牙槽骨', '#f4ce96')
    return entries
  }
  if (fx.manual) {
    add('牙釉质', '#c4e3ff')
    add('牙本质', '#ffbd47')
    add('牙髓', '#ff6b82')
    return entries
  }
  if (fx.fracture) add(fx.fracture <= 1 ? '裂纹' : '折裂面', '#65506a')
  if (fx.wear) add('磨耗面', fx.wear === 1 ? '#f5b840' : '#c3c9cc')
  if (fx.core && (!fx.crown || inside))
    add('树脂核', '#9cdffd', [sites.profile.radii[0] * 0.64, sites.top - 1.15, 0])
  if (fx.reduction && !fx.crown) add('预备牙体', '#e4aa59')
  if (fx.temporary) add('临时冠', '#ffba70', site.point)
  else if (fx.crown) add(fx.trial ? '试戴冠' : '修复冠', '#6dcef8', site.point)
  if (fx.decay) {
    const early = fx.decay < 0.27
    add(
      early ? (fx.site === 2 ? '根面变色' : '脱矿区') : '龋损',
      early ? '#e7e9da' : '#804625',
      depth(early ? 0.05 : site.enamel * 0.96),
    )
  }
  if (fx.resin && (!fx.crown || inside)) {
    add(
      fx.endo ? '封闭材料' : '树脂充填',
      fx.cure ? '#91d4f8' : '#2bb7ec',
      depth(fx.endo ? site.length * 0.66 : site.cavity * 0.5),
    )
  } else if (fx.access && !fx.resin) {
    if (fx.spray > 0.04 && fx.spray < 0.96) add('窝洞冲洗水', '#32aeff', depth(site.cavity * 0.65))
    else if (fx.bond) add('粘接界面', '#1adbc9', depth(site.cavity))
    else
      add(
        fx.endo ? '开髓通道' : '窝洞',
        '#d09652',
        depth(fx.endo ? site.length * 0.44 : site.cavity * 0.65),
      )
  }
  if (inside) {
    if (fx.endo && fx.chamber >= 1) {
      if (
        !inCanal(fx.fill, '根管充填', '#f89223') &&
        !inCanal(
          fx.rinse?.map((v, i) => v * (1 - (fx.dry?.[i] || 0))),
          '根管冲洗液',
          '#49d3f5',
        ) &&
        !inCanal(fx.clean, '空根管', '#5881ab')
      ) {
        add('根髓', '#eb2751', canalPoint(sites.paths[0], 0.35))
      }
    } else if (fx.necrosis) add('坏死牙髓示意', '#71393e', [0, 2.95, 0])
    else if (fx.flare) add('受累牙髓', '#cc2541', [0, 3.58, 0])
    else add('牙髓', '#ff6b82', [0, 2.84, 0])
  }
  if (fx.apical) add('根尖周改变', '#ff703f', sites.apex)
  if (!entries.length) add('牙冠表面', '#b6dafa', site.point)
  return entries
}

function implantParts(fx) {
  return {
    crown: ceramicLift(fx.ceramic) < 13,
    abutment:
      postLift(fx.abutment) < 13
        ? features.ABUTMENT
        : capLift(fx.cap, fx.uncap) < 13
          ? features.CAP
          : null,
    fixture: fixtureLift(fx.fixture) < 16,
  }
}

// Labels under the separated parts must follow the active case. Once a
// part leaves the field it must not be described as a natural tooth layer.
export function oralSplit(fx) {
  if (!fx?.oral) return null
  const gum = [describeFeature(features.BONE, fx)[0], -10.55]
  if (fx.oral === 'extraction') return [fx.extract < 0.74 ? ['天然牙', -9] : null, null, gum, null]
  const { crown, abutment, fixture } = implantParts(fx)
  return [
    crown && [describeFeature(features.CERAMIC)[0], 0.1],
    abutment && [describeFeature(abutment)[0], -1.61],
    gum,
    fixture && [describeFeature(features.FIXTURE)[0], -8.2],
  ]
}
