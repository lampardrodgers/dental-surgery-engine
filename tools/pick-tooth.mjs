// Exercise the same list and quadrant buttons in the offline recording
// (which uses a paused clock) and in the browser regression suites.
export async function pickTooth(page, key) {
  const click = (selector) => page.locator(selector).evaluate((button) => button.click())
  await click('#model')
  await click('[data-picker=list]')
  const code = key === 'pearl' ? 37 : Number(key)
  if (code) await click('[data-zone="' + Math.floor(code / 10) + '"]')
  const row = page.locator('[data-tooth="' + key + '"]')
  await row.waitFor({ state: 'visible' })
  await row.evaluate((button) => button.click())
  await page.locator('#atlas').waitFor({ state: 'hidden' })
  await page.locator('#loading').waitFor({ state: 'hidden' })
}
