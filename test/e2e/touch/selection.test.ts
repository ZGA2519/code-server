import { Page } from "@playwright/test"
import { describe, expect } from "../baseFixture"
import { openTestFile, Point, test, Touch, updateSettings } from "../models/touch"

const start = ".touch-selection-handle.start"
const end = ".touch-selection-handle.end"
const bar = ".touch-selection-bar"

/** The middle of a character; the line is counted from the first one in view. */
async function charPoint(page: Page, line: number, column: number): Promise<Point> {
  await page.waitForFunction(
    (line) => document.querySelectorAll(".editor-instance .view-lines .view-line > span").length >= line,
    line,
  )
  return page.evaluate(
    ([line, column]) => {
      const lines = Array.from(document.querySelectorAll<HTMLElement>(".editor-instance .view-lines .view-line"))
      lines.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      const rect = lines[line - 1].getBoundingClientRect()
      const text = lines[line - 1].querySelector("span")!
      const width = text.getBoundingClientRect().width / text.textContent!.length
      return { x: text.getBoundingClientRect().left + (column - 0.5) * width, y: rect.top + rect.height / 2 }
    },
    [line, column],
  )
}

async function center(page: Page, selector: string): Promise<Point> {
  const box = (await page.locator(selector).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

const button = (page: Page, name: string) => page.locator(bar).getByRole("button", { name, exact: true })
const status = (page: Page) => page.locator("#status\\.editor\\.selection")

describe("touch selection", ["--disable-workspace-trust"], {}, () => {
  const text = "alpha beta gamma\nsecond line here\nthird line here\nfourth line here\n"

  test("should select a word with a double tap", async ({ codeServerPage, browserName }) => {
    const { page } = codeServerPage
    await openTestFile(codeServerPage, "a.txt", text)
    const point = await charPoint(page, 1, 8)
    if (browserName === "chromium") {
      await new Touch(page).doubleTap(point.x, point.y)
    } else {
      await page.touchscreen.tap(point.x, point.y)
      await page.touchscreen.tap(point.x, point.y)
    }
    await expect(status(page)).toContainText("(4 selected)")
    await expect(page.locator(start)).toBeVisible()
    await expect(page.locator(end)).toBeVisible()
    for (const name of ["Cut", "Copy", "Paste", "Select All", "More"]) {
      await expect(button(page, name)).toBeVisible()
    }
    await button(page, "Select All").tap()
    await expect(status(page)).toContainText(`(${text.length} selected)`)
  })

  test("should not show handles for a mouse", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    await openTestFile(codeServerPage, "a.txt", text)
    const from = await charPoint(page, 1, 7)
    const to = await charPoint(page, 1, 12)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 5 })
    await page.mouse.up()
    await expect(status(page)).toContainText("selected)")
    await expect(page.locator(start)).toBeHidden()
    await expect(page.locator(bar)).toBeHidden()
  })

  test.describe("gestures", () => {
    test.skip(({ browserName }) => browserName !== "chromium", "only Chromium can hold and drag")

    test("should be able to hold more than once", async ({ codeServerPage }) => {
      const { page } = codeServerPage
      await openTestFile(codeServerPage, "a.txt", text)
      const touch = new Touch(page)
      for (const [column, length] of [
        [8, 4],
        [2, 5],
        [14, 5],
      ]) {
        const point = await charPoint(page, 1, column)
        await touch.hold(point.x, point.y)
        await touch.up()
        await expect(status(page)).toContainText(`(${length} selected)`)
        await page.keyboard.press("ArrowRight")
        await expect(page.locator(bar)).toBeHidden()
      }
    })

    test("should select the held word and extend it with a handle", async ({ codeServerPage }) => {
      const { page } = codeServerPage
      await openTestFile(codeServerPage, "a.txt", text)
      const touch = new Touch(page)
      const point = await charPoint(page, 1, 8)
      await touch.hold(point.x, point.y)
      await expect(status(page)).toContainText("(4 selected)")
      await touch.up()
      await expect(page.locator(".context-view.monaco-component .monaco-menu")).toHaveCount(0)

      // From after "beta" on the first line to the same column on the third.
      const from = await center(page, end)
      const lineHeight = (await charPoint(page, 2, 1)).y - (await charPoint(page, 1, 1)).y
      await touch.drag(from, { x: from.x, y: from.y + 2 * lineHeight })
      await expect(status(page)).toContainText(`(${"beta gamma\nsecond line here\nthird line".length} selected)`)
      await expect(button(page, "Copy")).toBeVisible()
    })

    test("should flip when a handle is dragged past the other", async ({ codeServerPage }) => {
      const { page } = codeServerPage
      await openTestFile(codeServerPage, "a.txt", text)
      const touch = new Touch(page)
      const point = await charPoint(page, 1, 8)
      await touch.hold(point.x, point.y)
      await touch.up()
      const from = await center(page, end)
      const width = (await charPoint(page, 1, 2)).x - (await charPoint(page, 1, 1)).x
      await touch.drag(from, { x: from.x - 10 * width, y: from.y })
      await expect(status(page)).toContainText("(6 selected)")
    })

    test("should scroll when a handle is dragged to the edge", async ({ codeServerPage }) => {
      const { page } = codeServerPage
      const lines = Array.from({ length: 300 }, (_, i) => `line ${i + 1}`)
      await openTestFile(codeServerPage, "long.txt", lines.join("\n"))
      const touch = new Touch(page)
      const point = await charPoint(page, 2, 2)
      await touch.hold(point.x, point.y)
      await touch.up()
      const from = await center(page, end)
      const editor = (await page.locator(".editor-instance").boundingBox())!
      const to = { x: from.x, y: editor.y + editor.height - 8 }
      await touch.down([from])
      await touch.move([{ x: from.x, y: from.y + 50 }])
      await touch.move([to])
      await expect(page.getByText("line 80", { exact: true })).toBeVisible({ timeout: 10000 })
      await touch.up()
    })

    test("should keep the selection while scrolling", async ({ codeServerPage }) => {
      const { page } = codeServerPage
      const lines = Array.from({ length: 300 }, (_, i) => `line ${i + 1}`)
      await openTestFile(codeServerPage, "long.txt", lines.join("\n"))
      const touch = new Touch(page)
      const point = await charPoint(page, 2, 2)
      await touch.hold(point.x, point.y)
      await touch.up()
      await touch.drag({ x: point.x + 200, y: 600 }, { x: point.x + 200, y: 200 })
      await expect(page.getByText("line 1", { exact: true })).toHaveCount(0)
      await expect(status(page)).toContainText("(4 selected)")
      await expect(page.locator(start)).toBeHidden()
      await expect(page.locator(bar)).toBeHidden()
    })

    for (const reverse of [false, true]) {
      test(`should copy and paste a selection made ${reverse ? "backward" : "forward"}`, async ({
        codeServerPage,
        context,
      }) => {
        const { page } = codeServerPage
        await context.grantPermissions(["clipboard-read", "clipboard-write"])
        await openTestFile(codeServerPage, "a.txt", text)
        const touch = new Touch(page)
        const point = await charPoint(page, 1, 8)
        await touch.hold(point.x, point.y)
        await touch.up()
        const width = (await charPoint(page, 1, 2)).x - (await charPoint(page, 1, 1)).x
        const from = await center(page, reverse ? start : end)
        await touch.drag(from, { x: from.x + (reverse ? -6 : 6) * width, y: from.y })
        await expect(status(page)).toContainText("(10 selected)")
        await button(page, "Copy").tap()
        await expect
          .poll(() => page.evaluate(() => navigator.clipboard.readText()))
          .toBe(reverse ? "alpha beta" : "beta gamma")

        const other = await charPoint(page, 2, 3)
        await touch.hold(other.x, other.y)
        await touch.up()
        await button(page, "Paste").tap()
        await expect(page.locator(".editor-instance .view-lines")).toContainText(
          reverse ? /alpha\sbeta\sline/ : /beta\sgamma\sline/,
        )
      })
    }

    test("should not offer to change a read-only file", async ({ codeServerPage }) => {
      const { page } = codeServerPage
      await updateSettings(codeServerPage, { "files.readonlyInclude": { "**/readonly.txt": true } })
      await openTestFile(codeServerPage, "readonly.txt", text)
      const touch = new Touch(page)
      const point = await charPoint(page, 1, 8)
      await touch.hold(point.x, point.y)
      await touch.up()
      await expect(button(page, "Copy")).toBeVisible()
      await expect(button(page, "Cut")).toHaveCount(0)
      await expect(button(page, "Paste")).toHaveCount(0)
    })

    test("should keep the buttons while the selection changes", async ({ codeServerPage }) => {
      const { page } = codeServerPage
      await openTestFile(codeServerPage, "a.txt", text)
      const touch = new Touch(page)
      const point = await charPoint(page, 1, 8)
      await touch.hold(point.x, point.y)
      await touch.up()
      // A tap is lost if its button is replaced before the finger lifts.
      const copy = (await button(page, "Copy").elementHandle())!
      const width = (await charPoint(page, 1, 2)).x - (await charPoint(page, 1, 1)).x
      const from = await center(page, end)
      await touch.drag(from, { x: from.x + 6 * width, y: from.y })
      await expect(status(page)).toContainText("(10 selected)")
      expect(await copy.evaluate((element) => element.isConnected)).toBe(true)
    })

    test("should open the normal menu with More", async ({ codeServerPage }) => {
      const { page } = codeServerPage
      await openTestFile(codeServerPage, "a.txt", text)
      const touch = new Touch(page)
      const point = await charPoint(page, 1, 8)
      await touch.hold(point.x, point.y)
      await touch.up()
      await button(page, "More").tap()
      await expect(page.getByText("Change All Occurrences")).toBeVisible()
      await expect(status(page)).toContainText("(4 selected)")
    })
  })
})
