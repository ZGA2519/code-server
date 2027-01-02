import { Locator, Page } from "@playwright/test"
import { describe, expect } from "../baseFixture"
import { CodeServerPage } from "../models/CodeServer"
import { openTestFile, setKeyboard, test, updateSettings } from "../models/touch"

/** The size of the area that reacts to a finger around the center of an element. */
async function hitArea(locator: Locator): Promise<{ width: number; height: number }> {
  return locator.evaluate((element) => {
    const box = element.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    const reach = (dx: number, dy: number) => {
      let distance = 0
      while (distance < 200 && element.contains(document.elementFromPoint(x + dx * distance, y + dy * distance))) {
        distance += 0.5
      }
      return distance
    }
    return {
      // Both directions count the center.
      width: reach(-1, 0) + reach(1, 0) - 0.5,
      height: reach(0, -1) + reach(0, 1) - 0.5,
    }
  })
}

function targets(page: Page) {
  return {
    row: page.locator(".explorer-folders-view .monaco-list-row", { hasText: "one.txt" }),
    tab: page.locator(".tab.active"),
    close: page.locator(".tab.active .tab-actions .action-label"),
    activity: page.locator(".part.activitybar .composite-bar .action-item").nth(1),
    menuItem: page.locator(".context-view.monaco-component .monaco-menu .action-menu-item").first(),
  }
}

async function start(codeServerPage: CodeServerPage, settings: Record<string, unknown>) {
  await updateSettings(codeServerPage, settings)
  await openTestFile(codeServerPage, "one.txt", "one")
  const all = targets(codeServerPage.page)
  await all.row.waitFor()
  return all
}

for (const modernUI of [true, false]) {
  describe(`touch targets, modern UI ${modernUI}`, ["--disable-workspace-trust"], {}, () => {
    test("should be large enough for a finger", async ({ codeServerPage }) => {
      const { row, tab, close, activity, menuItem } = await start(codeServerPage, {
        "workbench.experimental.modernUI": modernUI,
      })
      expect((await hitArea(row)).height).toBeGreaterThanOrEqual(44)
      expect((await hitArea(tab)).height).toBeGreaterThanOrEqual(44)
      const closeArea = await hitArea(close)
      expect(closeArea.width).toBeGreaterThanOrEqual(44)
      expect(closeArea.height).toBeGreaterThanOrEqual(44)
      const nameBox = (await tab.locator(".label-name").boundingBox())!
      expect(nameBox.x + nameBox.width).toBeLessThanOrEqual((await close.boundingBox())!.x)
      const activityArea = await hitArea(activity)
      expect(activityArea.width).toBeGreaterThanOrEqual(44)
      expect(activityArea.height).toBeGreaterThanOrEqual(44)

      // The text must stay in the middle of the larger row.
      const rowBox = (await row.boundingBox())!
      const textBox = (await row.locator(".label-name").first().boundingBox())!
      expect(Math.abs(rowBox.y + rowBox.height / 2 - (textBox.y + textBox.height / 2))).toBeLessThanOrEqual(2)

      await row.click({ button: "right" })
      await menuItem.waitFor()
      expect((await hitArea(menuItem)).height).toBeGreaterThanOrEqual(44)
    })

    test("should keep their size when touch is off", async ({ codeServerPage }) => {
      const { row, tab, activity, menuItem } = await start(codeServerPage, {
        "workbench.experimental.modernUI": modernUI,
        "workbench.touch.enabled": "off",
      })
      expect((await row.boundingBox())!.height).toBe(22)
      expect((await tab.boundingBox())!.height).toBe(modernUI ? 31 : 35)
      expect((await activity.boundingBox())!.height).toBe(modernUI ? 36 : 48)
      await row.click({ button: "right" })
      await menuItem.waitFor()
      expect((await menuItem.boundingBox())!.height).toBe(24)
      await expect(codeServerPage.page.locator(".monaco-workbench")).not.toHaveClass(/touch-enabled/)
    })
  })
}

describe("touch layout", ["--disable-workspace-trust"], {}, () => {
  /** How far the bottom of the workbench is from the bottom of what can be seen. */
  async function gap(page: Page): Promise<number> {
    return page.evaluate(() => {
      const workbench = document.querySelector(".monaco-workbench")!.getBoundingClientRect()
      return Math.round(window.visualViewport!.height - workbench.bottom)
    })
  }

  test("should fill the screen after rotating", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    const { width, height } = page.viewportSize()!
    // The workbench may still be starting, which takes a while on a slow machine.
    await page.setViewportSize({ width: height, height: width })
    await expect.poll(() => gap(page), { timeout: 30000 }).toBe(0)
    await page.setViewportSize({ width, height })
    await expect.poll(() => gap(page)).toBe(0)
  })

  test("should fill the screen after the keyboard closes", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    await openTestFile(codeServerPage, "one.txt", "one")
    await setKeyboard(page, 300)
    await expect(page.locator(".touch-key-row")).toBeVisible()
    await setKeyboard(page, 0)
    await expect(page.locator(".touch-key-row")).toBeHidden()
    await expect.poll(() => gap(page)).toBe(0)
  })

  test("should color the page like the theme", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    const color = (selector: string) =>
      page.locator(selector).evaluate((element) => getComputedStyle(element).backgroundColor)
    await expect.poll(async () => (await color("body")) === (await color(".monaco-workbench"))).toBe(true)
    expect(await color("body")).not.toBe("rgba(0, 0, 0, 0)")
  })
})
