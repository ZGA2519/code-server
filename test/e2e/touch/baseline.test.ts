import { describe, expect } from "../baseFixture"
import { openTestFile, test, Touch } from "../models/touch"

describe("touch baseline", ["--disable-workspace-trust"], {}, () => {
  test("should load the workbench as an iPad", async ({ codeServerPage }) => {
    await expect(codeServerPage.page.locator(".monaco-workbench")).toHaveClass(/\bios\b|\bmac\b/)
    expect(await codeServerPage.page.evaluate(() => navigator.maxTouchPoints)).toBeGreaterThan(0)
  })

  test("should scroll the editor with a finger drag", async ({ codeServerPage, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium can drag")
    const { page } = codeServerPage
    const lines = Array.from({ length: 300 }, (_, i) => `line ${i + 1}`)
    await openTestFile(codeServerPage, "long.txt", lines.join("\n"))
    await expect(page.getByText("line 1", { exact: true })).toBeVisible()

    const box = (await page.locator(".monaco-editor .lines-content").first().boundingBox())!
    const x = Math.max(box.x, 0) + 200
    await new Touch(page).drag({ x, y: 600 }, { x, y: 200 })

    await expect(page.getByText("line 1", { exact: true })).toHaveCount(0)
  })
})
