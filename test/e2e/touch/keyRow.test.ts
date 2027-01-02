import { Page } from "@playwright/test"
import { promises as fs } from "fs"
import * as path from "path"
import { describe, expect } from "../baseFixture"
import { openTerminal, openTestFile, setKeyboard, test, updateSettings } from "../models/touch"

const row = ".touch-key-row"
const key = (page: Page, name: string) => page.locator(row).getByRole("button", { name, exact: true })
const lines = (page: Page) => page.locator(".editor-instance .view-lines")
const position = (page: Page) => page.locator("#status\\.editor\\.selection")

describe("touch key row", ["--disable-workspace-trust"], {}, () => {
  test("should show above the keyboard and keep the cursor in view", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    const text = Array.from({ length: 25 }, (_, i) => `line ${i + 1}`).join("\n")
    await openTestFile(codeServerPage, "a.txt", text)
    await expect(page.locator(row)).toBeHidden()

    // Only the shortcut bar of a hardware keyboard.
    await setKeyboard(page, 69)
    await expect(page.locator(row)).toBeHidden()
    await setKeyboard(page, 0)

    await page.keyboard.press("Meta+ArrowDown")
    await expect(position(page)).toContainText("Ln 25")
    await setKeyboard(page, 400)
    await expect(page.locator(row)).toBeVisible()
    const box = (await page.locator(row).boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(820 - 400)
    await expect
      .poll(async () => {
        const cursor = await page.locator(".editor-instance .cursors-layer .cursor").first().boundingBox()
        return cursor ? cursor.y + cursor.height <= box.y : false
      })
      .toBe(true)
    const status = (await page.locator(".part.statusbar").boundingBox())!
    expect(status.y + status.height).toBeLessThanOrEqual(box.y)

    await setKeyboard(page, 0)
    await expect(page.locator(row)).toBeHidden()
  })

  test("should not show when turned off", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    await updateSettings(codeServerPage, { "workbench.touch.enabled": "off" })
    await openTestFile(codeServerPage, "a.txt", "one")
    await setKeyboard(page, 400)
    await expect(page.locator(".part.statusbar")).toBeVisible()
    await expect(page.locator(row)).toBeHidden()
  })

  test("should type in the editor and keep the focus", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    await updateSettings(codeServerPage, { "editor.insertSpaces": true, "editor.tabSize": 4 })
    await openTestFile(codeServerPage, "a.txt", "one\ntwo")
    await setKeyboard(page, 400)

    await key(page, "Down").tap()
    await expect(position(page)).toContainText("Ln 2, Col 1")
    await key(page, "Right").tap()
    await expect(position(page)).toContainText("Ln 2, Col 2")
    await key(page, "Left").tap()
    await key(page, "Up").tap()
    await expect(position(page)).toContainText("Ln 1, Col 1")
    await key(page, "Tab").tap()
    await expect(position(page)).toContainText("Ln 1, Col 5")
    await key(page, "Undo").tap()
    await expect(position(page)).toContainText("Ln 1, Col 1")
    await key(page, "/").tap()
    await key(page, "|").tap()
    await key(page, "( )").tap()
    await key(page, "{ }").tap()
    await page.keyboard.type("x")
    await expect(lines(page)).toContainText("/|({x})one")
  })

  test("should close the keyboard with Hide and suggestions with Esc", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    await openTestFile(codeServerPage, "a.txt", "elephant\n\n")
    await page.keyboard.press("ArrowDown")
    await setKeyboard(page, 400)
    await page.keyboard.type("ele")
    await page.keyboard.press("Control+Space")
    await expect(page.locator(".suggest-widget.visible")).toBeVisible()
    await key(page, "Esc").tap()
    await expect(page.locator(".suggest-widget.visible")).toHaveCount(0)

    await key(page, "Hide").tap()
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
  })

  test("should apply Cmd to one key only", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    await updateSettings(codeServerPage, { "files.autoSave": "off" })
    await openTestFile(codeServerPage, "a.txt", "one")
    await setKeyboard(page, 400)
    const cmd = key(page, "Cmd")
    await page.keyboard.type("x")
    await expect(page.locator(".tab.dirty")).toHaveCount(1)
    await cmd.tap()
    await expect(cmd).toHaveAttribute("aria-pressed", "true")
    await page.keyboard.press("s")
    await expect(page.locator(".tab.dirty")).toHaveCount(0)
    await expect(cmd).toHaveAttribute("aria-pressed", "false")
    await page.keyboard.type("s")
    await expect(lines(page)).toContainText("xsone")
  })

  test("should run clipboard commands with Cmd", async ({ codeServerPage, context, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium can grant the clipboard permission")
    const { page } = codeServerPage
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await openTestFile(codeServerPage, "a.txt", "one")
    await setKeyboard(page, 400)
    for (const name of ["a", "c"]) {
      await key(page, "Cmd").tap()
      await page.keyboard.press(name)
    }
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("one")
    await page.keyboard.press("ArrowRight")
    await key(page, "Cmd").tap()
    await page.keyboard.press("v")
    await expect(lines(page)).toContainText("oneone")
    await key(page, "Cmd").tap()
    await page.keyboard.press("z")
    await expect(lines(page)).not.toContainText("oneone")
  })

  test("should clear a sticky key when the focus moves", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    await openTestFile(codeServerPage, "a.txt", "one")
    await setKeyboard(page, 400)
    const ctrl = key(page, "Ctrl")
    await ctrl.tap()
    await expect(ctrl).toHaveAttribute("aria-pressed", "true")
    await page.locator(".explorer-folders-view .monaco-list").focus()
    await expect(ctrl).toHaveAttribute("aria-pressed", "false")
  })

  test("should clear a sticky key when the focus moves into a frame", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    await openTestFile(codeServerPage, "a.txt", "one")
    await setKeyboard(page, 400)
    await key(page, "Ctrl").tap()
    await expect(key(page, "Ctrl")).toHaveAttribute("aria-pressed", "true")
    await page.evaluate(() => {
      const frame = document.createElement("iframe")
      document.body.appendChild(frame)
      frame.contentWindow!.focus()
    })
    await expect(key(page, "Ctrl")).toHaveAttribute("aria-pressed", "false")
  })

  test("should not replace text when used while composing", async ({ codeServerPage, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium can compose text in a test")
    const { page } = codeServerPage
    // Safari does not have this API.
    await updateSettings(codeServerPage, { "editor.editContext": false })
    await openTestFile(codeServerPage, "a.txt", "")
    await setKeyboard(page, 400)
    const session = await page.context().newCDPSession(page)
    const compose = (text: string) =>
      session.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length })
    await compose("に")
    await expect(lines(page)).toContainText("に")
    await key(page, "/").tap()
    await expect(lines(page)).toContainText("に/")
    await compose("ほ")
    await expect(lines(page)).toContainText("に/ほ")
  })

  test("should interrupt a command in the terminal with Ctrl", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    // Sticky scroll is a second terminal on top of the first.
    await updateSettings(codeServerPage, { "terminal.integrated.stickyScroll.enabled": false })
    await openTerminal(codeServerPage)
    await setKeyboard(page, 400)
    const terminal = page.locator(".terminal-wrapper.active")
    await page.keyboard.type("sleep 100")
    await page.keyboard.press("Enter")
    await page.waitForTimeout(1000)
    await key(page, "Ctrl").tap()
    await page.keyboard.press("c")
    await page.keyboard.type("echo done ")
    await key(page, "|").tap()
    await page.keyboard.type(" cat >interrupted.txt")
    await page.keyboard.press("Enter")
    const file = path.join(await codeServerPage.workspaceDir, "interrupted.txt")
    await expect.poll(() => fs.readFile(file, "utf8").catch(() => ""), { timeout: 15000 }).toBe("done\n")

    const box = (await page.locator(row).boundingBox())!
    const screen = (await terminal.locator(".xterm-screen").boundingBox())!
    expect(screen.y + screen.height).toBeLessThanOrEqual(box.y)
  })
})
