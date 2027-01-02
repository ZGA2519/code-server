import { describe, expect } from "../baseFixture"
import { test, updateSettings } from "../models/touch"

for (const modernUI of [true, false]) {
  describe(`touch menu, modern UI ${modernUI}`, ["--disable-workspace-trust"], {}, () => {
    test("should draw the application menu above everything else", async ({ codeServerPage }) => {
      const { page } = codeServerPage
      await updateSettings(codeServerPage, { "workbench.experimental.modernUI": modernUI })

      // Make sure the setting took effect, otherwise both runs test the same thing.
      const workbench = page.locator(".monaco-workbench")
      await (modernUI ? expect(workbench).toHaveClass(/modern-ui/) : expect(workbench).not.toHaveClass(/modern-ui/))

      await page.getByRole("menuitem", { name: "Application Menu" }).tap()

      // Every item must be the thing that is hit at its own position, otherwise
      // something else is drawn over it or it is cut off.
      const covered = await page.evaluate(() => {
        const items = Array.from(document.querySelectorAll(".menubar-menu-items-holder .action-menu-item"))
        return {
          count: items.length,
          covered: items
            .filter((item) => {
              const { left, top, width, height } = item.getBoundingClientRect()
              const hit = document.elementFromPoint(left + width / 2, top + height / 2)
              return !hit || !hit.closest(".menubar-menu-items-holder")
            })
            .map((item) => item.textContent),
        }
      })
      expect(covered.count).toBeGreaterThan(3)
      expect(covered.covered).toEqual([])
    })

    // On a real iPad the menu is cut off or drawn behind the side bar, which
    // none of the test browsers reproduce.  Being outside of every element that
    // clips its contents is what keeps it visible there.
    // See https://github.com/microsoft/vscode/issues/353997.
    test("should not open the application menu inside an element that clips it", async ({ codeServerPage }) => {
      const { page } = codeServerPage
      await updateSettings(codeServerPage, { "workbench.experimental.modernUI": modernUI })

      await page.getByRole("menuitem", { name: "Application Menu" }).tap()
      await page.locator(".menubar-menu-items-holder").first().waitFor()

      const clippedBy = await page.evaluate(() => {
        const names: string[] = []
        const menu = document.querySelector(".menubar-menu-items-holder")!
        if (menu.matches(":popover-open")) {
          return names // In the top layer, which ancestors cannot clip.
        }
        let element = menu.parentElement
        while (element && !element.classList.contains("monaco-workbench")) {
          if (getComputedStyle(element).overflow !== "visible") {
            names.push(element.className)
          }
          element = element.parentElement
        }
        return names
      })
      expect(clippedBy).toEqual([])
    })
  })
}

describe("touch menu, touch off", ["--disable-workspace-trust"], {}, () => {
  test("should open the application menu like upstream", async ({ codeServerPage }) => {
    const { page } = codeServerPage
    await updateSettings(codeServerPage, { "workbench.touch.enabled": "off" })
    await page.getByRole("menuitem", { name: "Application Menu" }).tap()
    const menu = page.locator(".menubar-menu-items-holder").first()
    await menu.waitFor()
    await expect(menu).not.toHaveAttribute("popover")
  })
})
