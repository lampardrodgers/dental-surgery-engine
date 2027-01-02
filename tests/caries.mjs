// Compare the same surface pixels while scrubbing an untreated case. Counting
// the area alone would miss an entrance that vanishes as the lesion migrates.
import { pickTooth } from "../tools/pick-tooth.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { track } from "../src/timeline.js";
import { info } from "../src/dentition.js";
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 840 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (!process.env.TEST_URL) await page.context().setOffline(true);
  await page.goto(
    process.env.TEST_URL ||
      pathToFileURL(resolve("dist/offline/Dental-Studio.html")).href,
  );
  const ready = () => page.locator("#loading").waitFor({ state: "hidden" });
  const click = (s) => page.locator(s).evaluate((e) => e.click());
  await ready();
  await click("[data-module=disease]");
  for (const [tooth, id] of [
    [37, 0],
    [37, 3],
    [37, 4],
    [11, 0],
    [26, 0],
  ]) {
    if (tooth !== 37) {
      await pickTooth(page, String(tooth));
      await ready();
    }
    await click('[data-case="' + id + '"]');
    await click("[data-view=whole]");
    const line = track("disease", id, info(tooth).channels);
    const stops = [
      0,
      1,
      1.34,
      1.6,
      1.9,
      2,
      2.42,
      3,
      ...(line.last > 3 ? [3.5, 4] : []),
      1,
      0,
    ];
    const result = await page.evaluate(
      async (times) => {
        const c = document.querySelector("#viewport canvas"),
          data = document.createElement("canvas");
        data.width = c.width;
        data.height = c.height;
        const ctx = data.getContext("2d", { willReadFrequently: true });
        const range = document.querySelector("#timeline");
        const read = async (t) => {
          range.value = t;
          range.dispatchEvent(new Event("input"));
          await new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          );
          ctx.globalCompositeOperation = "copy";
          ctx.drawImage(c, 0, 0);
          return ctx.getImageData(0, 0, c.width, c.height).data;
        };
        const start = await read(times[0]),
          early = await read(times[1]);
        const diff = (a, b, i) =>
          Math.max(
            Math.abs(a[i] - b[i]),
            Math.abs(a[i + 1] - b[i + 1]),
            Math.abs(a[i + 2] - b[i + 2]),
          );
        const patch = [];
        for (let i = 0; i < start.length; i += 4)
          if (start[i + 3] > 240 && diff(start, early, i) > 17) patch.push(i);
        const retained = [];
        for (const t of times.slice(2)) {
          const frame = await read(t);
          retained.push(
            patch.filter((i) => diff(start, frame, i) > 8).length /
              patch.length,
          );
        }
        return { size: patch.length, retained };
      },
      stops.map((u) => line.timeAt(u)),
    );
    console.log(
      tooth,
      id,
      result.size,
      result.retained.map((x) => x.toFixed(3)).join(" "),
    );
    assert.ok(result.size > 100, "The first patch should be visible");
    assert.ok(
      result.retained.slice(0, -1).every((x) => x > 0.97),
      "Damaged enamel disappeared",
    );
    assert.ok(
      result.retained.at(-1) < 0.01,
      "Seeking to healthy tissue left a residual stain",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
