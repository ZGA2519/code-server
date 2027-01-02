import { Page } from "@playwright/test"
import { CodeServerPage } from "../models/CodeServer"
import { describe, expect } from "../baseFixture"
import { openTerminal, Point, setKeyboard, test, Touch, updateSettings } from "../models/touch"

const controls = ".terminal-wrapper.active .touch-selection"
const button = (page: Page, name: string) => page.locator(controls).getByRole("button", { name, exact: true })

/** The middle of the first character of some text in the terminal. */
async function textPoint(page: Page, text: string): Promise<Point> {
  const find = (text: string): Point | undefined => {
    for (const row of document.querySelectorAll(".terminal-wrapper.active .xterm-rows > div")) {
      let index = row.textContent!.indexOf(text)
      const nodes = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
      while (index >= 0 && nodes.nextNode()) {
        const node = nodes.currentNode as Text
        if (index < node.length) {
          const range = document.createRange()
          range.setStart(node, index)
          range.setEnd(node, index + 1)
          const rect = range.getBoundingClientRect()
          return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
        }
        index -= node.length
      }
    }
    return undefined
  }
  await page.waitForFunction(find, text)
  return (await page.evaluate(find, text))!
}

describe("touch terminal", ["--disable-workspace-trust"], {}, () => {
  test.skip(({ browserName }) => browserName !== "chromium", "only Chromium can hold and drag")

  /** Open a terminal that shows only the output of a command and a prompt. */
  async function run(codeServerPage: CodeServerPage, command: string, output: string): Promise<Touch> {
    const { page } = codeServerPage
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
    await updateSettings(codeServerPage, {
      // Only the DOM renderer has the text in the page.
      "terminal.integrated.gpuAcceleration": "off",
      // This is a second terminal on top of the first.
      "terminal.integrated.stickyScroll.enabled": false,
      // Otherwise the terminals of the previous tests come back.
      "terminal.integrated.enablePersistentSessions": false,
    })
    await openTerminal(codeServerPage)
    await page.keyboard.type(`clear; ${command}`)
    await page.keyboard.press("Enter")
    // Wait for the output, since the command itself contains some of the text that the tests look for.
    const rows = page.locator(".terminal-wrapper.active .xterm-rows")
    await expect(rows).toContainText(output, { timeout: 15000 })
    await expect(rows).not.toContainText("clear;")
    return new Touch(page)
  }

  const print = "printf 'hello big-%s again\\nsecond line here\\n' world"
  const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText())

  test("should scroll by dragging", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    const touch = await run(codeServerPage, "seq 1001 1200", "1199")
    const from = await textPoint(page, "1200")
    await touch.drag({ x: from.x + 100, y: from.y - 100 }, { x: from.x + 100, y: from.y })
    await expect(page.locator(".terminal-wrapper.active .xterm-rows")).not.toContainText("1200")
    await expect(page.locator(controls)).toHaveCount(0)
  })

  test("should select the held word, then copy and paste it", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    const touch = await run(codeServerPage, print, "big-world")
    const point = await textPoint(page, "world")
    await touch.hold(point.x, point.y)
    await expect(page.locator(controls).locator(".start")).toBeVisible()
    await expect(page.locator(controls).locator(".end")).toBeVisible()
    await touch.up()
    await button(page, "Copy").tap()
    await expect.poll(() => clipboard(page)).toBe("big-world")
    await expect(page.locator(controls)).toHaveCount(0)

    await touch.hold(point.x, point.y)
    await touch.up()
    await button(page, "Paste").tap()
    await expect(page.locator(".terminal-wrapper.active .xterm-rows")).toContainText(/big-world[^]*big-world/)
  })

  test("should extend the selection across lines with a handle", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    const touch = await run(codeServerPage, print, "big-world")
    const point = await textPoint(page, "world")
    await touch.hold(point.x, point.y)
    await touch.up()

    const box = (await page.locator(controls).locator(".end").boundingBox())!
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const end = await textPoint(page, " again")
    const to = await textPoint(page, " here")
    await touch.drag(from, { x: from.x + to.x - end.x, y: from.y + to.y - end.y })
    await button(page, "Copy").tap()
    await expect.poll(() => clipboard(page)).toBe("big-world again\nsecond line")
  })

  test("should copy with Cmd from the key row", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    const touch = await run(codeServerPage, print, "big-world")
    await setKeyboard(page, 300)
    const point = await textPoint(page, "world")
    await touch.hold(point.x, point.y)
    await touch.up()
    await page.locator(".touch-key-row").getByRole("button", { name: "Cmd" }).tap()
    await page.keyboard.press("c")
    await expect.poll(() => clipboard(page)).toBe("big-world")
  })

  test("should offer to paste when holding on nothing", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    const touch = await run(codeServerPage, print, "big-world")
    const point = await textPoint(page, "hello")
    await touch.hold(point.x + 400, point.y)
    await touch.up()
    await expect(button(page, "Paste")).toBeVisible()
    await expect(button(page, "Copy")).toHaveCount(0)
    await expect(page.locator(controls).locator(".start")).toBeHidden()

    await touch.tap(point.x + 20, point.y + 120)
    await expect(page.locator(controls)).toHaveCount(0)
  })
})
