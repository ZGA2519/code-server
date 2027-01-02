import { CDPSession, Page } from "@playwright/test"
import { promises as fs } from "fs"
import * as path from "path"
import { test as base } from "../baseFixture"
import { CodeServerPage } from "./CodeServer"

/** Like the base test but makes WebKit report a touch screen like an iPad. */
export const test = base.extend({
  page: async ({ page, browserName }, use) => {
    if (browserName === "webkit") {
      await page.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: () => 5 })
      })
    }
    await use(page)
  },
})

export interface Point {
  x: number
  y: number
}

/**
 * Sends real touch input through the Chrome DevTools protocol.  Playwright can
 * only tap by itself, and only Chromium allows more than that, so gestures that
 * hold or drag can only be tested in the "iPad" project.
 */
export class Touch {
  private session: Promise<CDPSession> | undefined
  private firstId = 0

  constructor(private readonly page: Page) {}

  private async send(type: "touchStart" | "touchMove" | "touchEnd", points: Point[]): Promise<void> {
    if (!this.session) {
      this.session = this.page.context().newCDPSession(this.page)
    }
    const session = await this.session
    await session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((point, id) => ({ ...point, id: this.firstId + id })),
    })
  }

  /** Put down all the given fingers. */
  async down(points: Point[]): Promise<void> {
    await this.send("touchStart", points)
  }

  async move(points: Point[]): Promise<void> {
    await this.send("touchMove", points)
  }

  /** Lift all fingers. */
  async up(): Promise<void> {
    await this.send("touchEnd", [])
    // Like on an iPad, where every touch has a new identifier.
    this.firstId += 10
  }

  async tap(x: number, y: number): Promise<void> {
    await this.down([{ x, y }])
    await this.up()
  }

  async doubleTap(x: number, y: number): Promise<void> {
    await this.tap(x, y)
    await this.page.waitForTimeout(80)
    await this.tap(x, y)
  }

  /** Press without lifting; call `up` to lift. */
  async hold(x: number, y: number, ms = 650): Promise<void> {
    await this.down([{ x, y }])
    await this.page.waitForTimeout(ms)
  }

  async drag(from: Point, to: Point, steps = 10): Promise<void> {
    await this.down([from])
    for (let i = 1; i <= steps; ++i) {
      await this.move([{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }])
      await this.page.waitForTimeout(16)
    }
    await this.up()
  }
}

/** Create a file in the workspace and open it with the keyboard. */
export async function openTestFile(codeServerPage: CodeServerPage, name: string, content: string): Promise<void> {
  const { page } = codeServerPage
  await fs.writeFile(path.join(await codeServerPage.workspaceDir, name), content)
  await page.keyboard.press("Meta+P")
  await page.locator(".quick-input-widget input").first().fill(name)
  await page.locator(".quick-input-list .monaco-list-row", { hasText: name }).first().waitFor()
  await page.keyboard.press("Enter")
  await page.locator(".tab", { hasText: name }).waitFor()
  await page.locator(".monaco-editor .view-line").first().waitFor()
  // Otherwise the first keys a test types can get lost.
  await page.locator(".editor-instance .monaco-editor.focused").waitFor()
}

/** Write user settings, then reload so the workbench starts with them. */
export async function updateSettings(codeServerPage: CodeServerPage, settings: Record<string, unknown>): Promise<void> {
  const dir = path.join(await codeServerPage.workspaceDir, "User")
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, "settings.json"), JSON.stringify(settings))
  await codeServerPage.page.reload()
  await codeServerPage.reloadUntilEditorIsReady()
}

/** Open a terminal with the keyboard, then tap it to focus it. */
export async function openTerminal(codeServerPage: CodeServerPage): Promise<void> {
  const { page } = codeServerPage
  await page.keyboard.press("F1")
  await page.locator(".quick-input-widget input").first().fill(">Terminal: Create New Terminal")
  await page.locator(".quick-input-list .monaco-list-row", { hasText: "Create New Terminal" }).first().waitFor()
  await page.keyboard.press("Enter")
  await page.locator(".terminal-wrapper.active .xterm-screen").tap()
  await page.locator("textarea.xterm-helper-textarea:focus").waitFor()
}

/** Pretend that the on-screen keyboard covers the bottom of the page; only the visual viewport shrinks for it. */
export async function setKeyboard(page: Page, height: number): Promise<void> {
  await page.evaluate((height) => {
    const viewport = window.visualViewport!
    Object.defineProperty(viewport, "height", { configurable: true, get: () => window.innerHeight - height })
    viewport.dispatchEvent(new Event("resize"))
  }, height)
}
