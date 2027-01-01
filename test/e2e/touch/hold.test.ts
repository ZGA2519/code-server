import { promises as fs } from "fs"
import * as path from "path"
import { describe, expect } from "../baseFixture"
import { test, Touch, updateSettings } from "../models/touch"

describe("touch hold", ["--disable-workspace-trust"], {}, () => {
  test.skip(({ browserName }) => browserName !== "chromium", "only Chromium can hold")

  // Chat always keeps a hidden menu of its own in the page.
  const menu = ".context-view.monaco-component .monaco-menu"

  test("should open a menu while still pressed and not pick an item when lifted", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    await fs.writeFile(path.join(await codeServerPage.workspaceDir, "held.txt"), "")
    const row = page.locator(".explorer-folders-view .monaco-list-row", { hasText: "held.txt" })
    const box = (await row.boundingBox())!

    const touch = new Touch(page)
    await touch.hold(box.x + 60, box.y + box.height / 2)
    await expect(page.locator(menu)).toHaveCount(1)
    await touch.up()

    await page.waitForTimeout(500)
    await expect(page.locator(menu)).toHaveCount(1)
    await expect(page.locator(menu).getByText("Rename...")).toBeVisible()
    await expect(page.locator(".tab", { hasText: "held.txt" })).toHaveCount(0)
  })

  test("should wait for the finger to lift when turned off", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    await fs.writeFile(path.join(await codeServerPage.workspaceDir, "held.txt"), "")
    await updateSettings(codeServerPage, { "workbench.touch.enabled": "off" })
    const row = page.locator(".explorer-folders-view .monaco-list-row", { hasText: "held.txt" })
    const box = (await row.boundingBox())!

    const touch = new Touch(page)
    await touch.hold(box.x + 60, box.y + box.height / 2, 900)
    await expect(page.locator(menu)).toHaveCount(0)
    await touch.up()
    await expect(page.locator(menu)).toHaveCount(1)
  })
})
