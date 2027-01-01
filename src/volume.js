export const planeBytes = 260 * 300 * 4
export const depth = 384
export const pitch = 0.05
export const extent = [15, 19.2, 13]
export const centerY = 1.3
export async function readVolume(name, slices, size = planeBytes) {
  let data
  if (window.embeddedVolumes?.[name]) {
    if (Uint8Array.fromBase64) data = Uint8Array.fromBase64(window.embeddedVolumes[name])
    else {
      const bytes = atob(window.embeddedVolumes[name])
      data = new Uint8Array(bytes.length)
      for (let i = 0; i < data.length; i++) data[i] = bytes.charCodeAt(i)
    }
  } else {
    const res = await fetch(new URL('models/' + name + '.bin.gz', document.baseURI))
    if (!res.ok) throw Error('无法载入 ' + name + ' (' + res.status + ')')
    data = new Uint8Array(await res.arrayBuffer())
  }
  // Some web servers automatically decompress .gz files.
  if (data[0] === 31 && data[1] === 139) {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
    if (slices === undefined) data = new Uint8Array(await new Response(stream).arrayBuffer())
    else {
      // Fill the final storage directly: a second decompressed copy of the
      // high-resolution model can exceed 110 MiB on a mobile browser.
      const reader = stream.getReader()
      const target = new Uint8Array(slices * size)
      let cursor = 0
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        if (cursor + value.length > target.length) {
          await reader.cancel()
          throw Error('模型尺寸不匹配，请刷新重试')
        }
        target.set(value, cursor)
        cursor += value.length
      }
      data = target.subarray(0, cursor)
    }
  }
  if (slices !== undefined && data.length !== slices * size)
    throw Error('模型数据不完整，请刷新重试')
  return data
}

export async function loadVolumes(worn = false, type = 37, compact = false, refined = false) {
  if (compact || (!worn && type !== 37)) {
    const tissueBytes = 192 * 150 * 130 * 4
    const vesselBytes = 144 * 128 * 100 * 3
    const name = worn ? 'compact-scan' : type === 37 ? 'compact-pearl' : 'tooth-' + type
    if (refined) {
      // The packaged iOS volume is the same shell followed by a page table
      // and the active bricks for one tooth. The mirror shares both fields.
      const data = await readVolume(name)
      const start = tissueBytes + 64 * 72 * 52 * 4
      const depth = (data.length - start) / (176 * 176 * 3)
      if (depth <= 0 || depth > 256 || depth % 11 !== 0)
        throw Error('神经血管模型数据不完整')
      return {
        full: data.subarray(0, tissueBytes),
        pages: data.subarray(tissueBytes, start),
        bundles: data.subarray(start),
        bundleSize: [176, 176, depth],
        half: true,
      }
    }
    const data = await readVolume(name, 1, tissueBytes + vesselBytes)
    return { full: data.subarray(0, tissueBytes), bundles: data.subarray(tissueBytes), half: true }
  }
  const [data, bundles] = await Promise.all([
    readVolume(worn ? 'scan' : 'pearl', worn ? 332 : 384),
    readVolume(worn ? 'bundles' : 'pearl-fibers', 288, 256 * 200 * 3),
  ])
  if (!worn) return { full: data, bundles }
  const full = new Uint8Array(depth * planeBytes)
  full.fill(255, 0, 52 * planeBytes)
  full.set(data, 52 * planeBytes)
  return { full, bundles }
}

export function indexOf(x, y, z) {
  const column = Math.floor(130 - z / pitch)
  const row = Math.floor(150 + x / pitch)
  const slice = Math.floor(218 - y / pitch)
  if (column < 0 || column >= 260 || row < 0 || row >= 300 || slice < 0 || slice >= depth) return -1
  return (slice * 300 * 260 + row * 260 + column) * 4
}

export function tissueAt(data, point) {
  const i = indexOf(...point)
  if (i < 0 || data[i] >= 128) return -1
  if (data[i + 2] < 128) return 3
  if (data[i + 1] < 128) return 0
  return data[i] + data[i + 3] >= 256 ? 2 : 1
}
