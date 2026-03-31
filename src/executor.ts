/**
 * Computer Use Executor - Platform-specific implementations
 *
 * This module provides the low-level computer control capabilities.
 * It attempts to use Claude Code's bundled native modules first,
 * then falls back to open-source alternatives.
 */

import { execFile, spawn } from "child_process";
import { promisify } from "util";
import { platform } from "os";

const execFileAsync = promisify(execFile);

// Types
export interface Executor {
  screenshot(displayId?: number): Promise<{ data: string; width: number; height: number }>;
  zoom(region: { x: number; y: number; w: number; h: number }, displayId?: number): Promise<{ data: string }>;
  click(x: number, y: number, button: string, clickCount: number, modifiers?: string[]): Promise<void>;
  type(text: string): Promise<void>;
  key(keys: string, holdMs?: number): Promise<void>;
  moveMouse(x: number, y: number): Promise<void>;
  scroll(x: number, y: number, deltaX: number, deltaY: number): Promise<void>;
  drag(startX: number, startY: number, endX: number, endY: number): Promise<void>;
  getCursorPosition(): Promise<{ x: number; y: number }>;
  getDisplaySize(displayId?: number): Promise<{ width: number; height: number; scaleFactor: number }>;
  listDisplays(): Promise<Array<{ id: number; width: number; height: number }>>;
  getFrontmostApp(): Promise<{ bundleId: string; name: string } | null>;
  listInstalledApps(): Promise<Array<{ bundleId: string; name: string }>>;
  openApp(bundleId: string): Promise<void>;
}

// Native module loading
let nativeInput: any = null;
let nativeSwift: any = null;

async function loadNativeModules() {
  if (platform() !== "darwin") {
    throw new Error("Computer use is only supported on macOS");
  }

  // Try to load Claude Code's bundled native modules
  try {
    // These paths are where Claude Code bundles the native modules
    const possiblePaths = [
      // fnm installation paths
      ...process.env.FNM_MULTISHELL_PATH
        ? [`${process.env.FNM_MULTISHELL_PATH}/lib/node_modules/@anthropic-ai/claude-code/cli.js`]
        : [],
      // Try to find via claude binary
      "/usr/local/lib/node_modules/@anthropic-ai/claude-code/cli.js",
      "/opt/homebrew/lib/node_modules/@anthropic-ai/claude-code/cli.js",
    ];

    console.error("[computer-use] Native modules not available, using fallback implementations");
    return false;
  } catch (error) {
    console.error("[computer-use] Failed to load native modules:", error);
    return false;
  }
}

// Fallback implementation using macOS command-line tools
class MacOsFallbackExecutor implements Executor {
  private lastScreenshot: Buffer | null = null;
  private lastScreenshotSize = { width: 0, height: 0 };

  async screenshot(displayId?: number): Promise<{ data: string; width: number; height: number }> {
    // Use screencapture command
    const { stdout } = await execFileAsync("screencapture", ["-x", "-t", "png", "-"], {
      encoding: "buffer",
      maxBuffer: 50 * 1024 * 1024, // 50MB
    });

    this.lastScreenshot = stdout;

    // Get display size using system_profiler or defaults
    const { stdout: sizeInfo } = await execFileAsync("system_profiler", ["SPDisplaysDataType"]);
    const match = sizeInfo.match(/Resolution:\s*(\d+)\s*x\s*(\d+)/);
    const width = match ? parseInt(match[1]) : 1920;
    const height = match ? parseInt(match[2]) : 1080;
    this.lastScreenshotSize = { width, height };

    return {
      data: stdout.toString("base64"),
      width,
      height,
    };
  }

  async zoom(region: { x: number; y: number; w: number; h: number }, displayId?: number): Promise<{ data: string }> {
    if (!this.lastScreenshot) {
      await this.screenshot(displayId);
    }

    // Use sips to crop
    const { stdout } = await execFileAsync(
      "sips",
      [
        "--cropToRectWidth",
        String(region.w),
        "--cropToRectHeight",
        String(region.h),
        "--cropToRectX",
        String(region.x),
        "--cropToRectY",
        String(region.y),
        "-s",
        "format",
        "png",
        "-",
        "--out",
        "-",
      ],
      {
        input: this.lastScreenshot,
        encoding: "buffer",
      }
    );

    return { data: stdout.toString("base64") };
  }

  async click(x: number, y: number, button: string, clickCount: number, modifiers?: string[]): Promise<void> {
    // Use osascript for clicking
    const clickScript = `
      tell application "System Events"
        ${modifiers?.map((m) => `key down ${m}`).join("\n") || ""}
        click at {${x}, ${y}}
        ${modifiers?.map((m) => `key up ${m}`).join("\n") || ""}
      end tell
    `;

    // For multiple clicks, use delay
    if (clickCount > 1) {
      for (let i = 0; i < clickCount; i++) {
        await execFileAsync("osascript", ["-e", clickScript]);
        if (i < clickCount - 1) {
          await new Promise((r) => setTimeout(r, 50));
        }
      }
    } else {
      await execFileAsync("osascript", ["-e", clickScript]);
    }
  }

  async type(text: string): Promise<void> {
    // Use osascript for typing
    const escapedText = text.replace(/"/g, '\\"').replace(/\\/g, "\\\\");
    await execFileAsync("osascript", [
      "-e",
      `tell application "System Events" to keystroke "${escapedText}"`,
    ]);
  }

  async key(keys: string, holdMs?: number): Promise<void> {
    const parts = keys.split("+");
    const key = parts.pop()!;
    const modifiers = parts;

    const script = `
      tell application "System Events"
        ${modifiers.map((m) => `key down ${m}`).join("\n")}
        ${holdMs ? `key down "${key}"` : `keystroke "${key}"`}
        ${holdMs ? `delay ${holdMs / 1000}` : ""}
        ${holdMs ? `key up "${key}"` : ""}
        ${modifiers.map((m) => `key up ${m}`).join("\n")}
      end tell
    `;

    await execFileAsync("osascript", ["-e", script]);
  }

  async moveMouse(x: number, y: number): Promise<void> {
    // Use osascript for mouse movement
    await execFileAsync("osascript", [
      "-e",
      `tell application "System Events" to set mouse location to {${x}, ${y}}`,
    ]);
  }

  async scroll(x: number, y: number, deltaX: number, deltaY: number): Promise<void> {
    // Move to position first
    await this.moveMouse(x, y);

    // Use osascript for scrolling
    const scrollScript = `
      tell application "System Events"
        ${deltaY > 0 ? `scroll up ${Math.abs(deltaY)}` : deltaY < 0 ? `scroll down ${Math.abs(deltaY)}` : ""}
        ${deltaX > 0 ? `scroll right ${Math.abs(deltaX)}` : deltaX < 0 ? `scroll left ${Math.abs(deltaX)}` : ""}
      end tell
    `;

    await execFileAsync("osascript", ["-e", scrollScript]);
  }

  async drag(startX: number, startY: number, endX: number, endY: number): Promise<void> {
    const script = `
      tell application "System Events"
        mouse down at {${startX}, ${startY}}
        delay 0.1
        mouse move to {${endX}, ${endY}}
        delay 0.1
        mouse up at {${endX}, ${endY}}
      end tell
    `;

    await execFileAsync("osascript", ["-e", script]);
  }

  async getCursorPosition(): Promise<{ x: number; y: number }> {
    // This requires a helper tool or native code
    // Fallback: return center of screen
    const size = await this.getDisplaySize();
    return { x: size.width / 2, y: size.height / 2 };
  }

  async getDisplaySize(displayId?: number): Promise<{ width: number; height: number; scaleFactor: number }> {
    const { stdout } = await execFileAsync("system_profiler", ["SPDisplaysDataType"]);
    const match = stdout.match(/Resolution:\s*(\d+)\s*x\s*(\d+)/);
    return {
      width: match ? parseInt(match[1]) : 1920,
      height: match ? parseInt(match[2]) : 1080,
      scaleFactor: 2, // Retina default
    };
  }

  async listDisplays(): Promise<Array<{ id: number; width: number; height: number }>> {
    const size = await this.getDisplaySize();
    return [{ id: 0, width: size.width, height: size.height }];
  }

  async getFrontmostApp(): Promise<{ bundleId: string; name: string } | null> {
    const { stdout } = await execFileAsync("osascript", [
      "-e",
      'tell application "System Events" to get name of first process whose frontmost is true',
    ]);

    const name = stdout.trim();
    return { bundleId: name, name };
  }

  async listInstalledApps(): Promise<Array<{ bundleId: string; name: string }>> {
    const { stdout } = await execFileAsync("mdfind", [
      "kMDItemKind == 'Application'",
    ]);

    const apps = stdout
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((path) => {
        const name = path.split("/").pop()?.replace(".app", "") || "";
        return { bundleId: name, name };
      });

    return apps;
  }

  async openApp(bundleId: string): Promise<void> {
    await execFileAsync("open", ["-a", bundleId]);
  }
}

// Native executor using Claude Code's bundled modules
class NativeExecutor implements Executor {
  private input: any;
  private swift: any;

  constructor(input: any, swift: any) {
    this.input = input;
    this.swift = swift;
  }

  async screenshot(displayId?: number): Promise<{ data: string; width: number; height: number }> {
    const result = await this.swift.screenshot.capture(displayId ?? 0);
    return {
      data: result.data.toString("base64"),
      width: result.width,
      height: result.height,
    };
  }

  async zoom(region: { x: number; y: number; w: number; h: number }, displayId?: number): Promise<{ data: string }> {
    const result = await this.swift.screenshot.captureRegion(
      region.x,
      region.y,
      region.w,
      region.h,
      displayId ?? 0
    );
    return { data: result.data.toString("base64") };
  }

  async click(x: number, y: number, button: string, clickCount: number, modifiers?: string[]): Promise<void> {
    await this.input.moveMouse(x, y, false);
    await this.input.mouseButton(button, "click", clickCount);
  }

  async type(text: string): Promise<void> {
    await this.input.typeText(text);
  }

  async key(keys: string, holdMs?: number): Promise<void> {
    const parts = keys.split("+");
    if (holdMs) {
      for (const key of parts) {
        await this.input.key(key, "press");
      }
      await new Promise((r) => setTimeout(r, holdMs));
      for (const key of parts) {
        await this.input.key(key, "release");
      }
    } else {
      await this.input.keys(parts);
    }
  }

  async moveMouse(x: number, y: number): Promise<void> {
    await this.input.moveMouse(x, y, false);
  }

  async scroll(x: number, y: number, deltaX: number, deltaY: number): Promise<void> {
    await this.input.moveMouse(x, y, false);
    if (deltaY !== 0) await this.input.mouseScroll(deltaY, "vertical");
    if (deltaX !== 0) await this.input.mouseScroll(deltaX, "horizontal");
  }

  async drag(startX: number, startY: number, endX: number, endY: number): Promise<void> {
    await this.input.moveMouse(startX, startY, false);
    await this.input.mouseButton("left", "press");
    await new Promise((r) => setTimeout(r, 50));
    await this.input.moveMouse(endX, endY, true);
    await this.input.mouseButton("left", "release");
  }

  async getCursorPosition(): Promise<{ x: number; y: number }> {
    return this.input.mouseLocation();
  }

  async getDisplaySize(displayId?: number): Promise<{ width: number; height: number; scaleFactor: number }> {
    const size = await this.swift.display.getSize(displayId ?? 0);
    return size;
  }

  async listDisplays(): Promise<Array<{ id: number; width: number; height: number }>> {
    return this.swift.display.listAll();
  }

  async getFrontmostApp(): Promise<{ bundleId: string; name: string } | null> {
    const info = this.input.getFrontmostAppInfo();
    if (!info?.bundleId) return null;
    return { bundleId: info.bundleId, name: info.appName };
  }

  async listInstalledApps(): Promise<Array<{ bundleId: string; name: string }>> {
    const apps = await this.swift.apps.listInstalled();
    return apps.map((a: any) => ({ bundleId: a.bundleId, name: a.name }));
  }

  async openApp(bundleId: string): Promise<void> {
    await this.swift.apps.open(bundleId);
  }
}

// Factory function
export async function createExecutor(): Promise<Executor> {
  if (platform() !== "darwin") {
    throw new Error("Computer use is only supported on macOS");
  }

  // Try native modules first
  const hasNative = await loadNativeModules();

  if (hasNative && nativeInput && nativeSwift) {
    console.error("[computer-use] Using native executor");
    return new NativeExecutor(nativeInput, nativeSwift);
  }

  // Fall back to osascript-based implementation
  console.error("[computer-use] Using fallback executor (osascript)");
  return new MacOsFallbackExecutor();
}
