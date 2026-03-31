#!/usr/bin/env node
/**
 * Computer Use MCP Server
 *
 * A standalone MCP server that provides computer control capabilities.
 * Extracted and reverse-engineered from Claude Code's built-in computer-use MCP.
 *
 * Usage:
 *   node dist/cli.js
 *   # Or add to Claude Code MCP config:
 *   # {
 *   #   "computer-use-standalone": {
 *   #     "type": "stdio",
 *   #     "command": "node",
 *   #     "args": ["/path/to/computer-use-mcp/dist/cli.js"]
 *   #   }
 *   # }
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { createExecutor } from "./executor.js";
import { getToolDefinitions } from "./tools.js";

const SERVER_NAME = "computer-use-standalone";
const SERVER_VERSION = "1.0.0";

interface Executor {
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

class ComputerUseServer {
  private server: Server;
  private executor: Executor | null = null;
  private grantedApps: Set<string> = new Set();
  private screenshotFiltering: boolean = false;

  constructor() {
    this.server = new Server(
      { name: SERVER_NAME, version: SERVER_VERSION },
      { capabilities: { tools: {} } }
    );

    this.setupHandlers();
  }

  private setupHandlers() {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      const apps = await this.getInstalledApps();
      return {
        tools: getToolDefinitions(apps, this.screenshotFiltering),
      };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        const result = await this.handleToolCall(name, args || {});
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: "text", text: `Error: ${message}` }],
          isError: true,
        };
      }
    });
  }

  private async handleToolCall(name: string, args: Record<string, unknown>) {
    switch (name) {
      case "request_access": {
        const { apps, reason, clipboardRead, clipboardWrite, systemKeyCombos } = args as {
          apps: string[];
          reason: string;
          clipboardRead?: boolean;
          clipboardWrite?: boolean;
          systemKeyCombos?: boolean;
        };

        // In standalone mode, we auto-grant all requested apps
        // In production, this would show a native dialog
        const granted: string[] = [];
        const denied: string[] = [];

        for (const app of apps) {
          // Auto-grant in standalone mode
          this.grantedApps.add(app);
          granted.push(app);
        }

        this.screenshotFiltering = process.platform === "darwin";

        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              granted,
              denied,
              screenshotFiltering: this.screenshotFiltering,
              clipboardRead: clipboardRead ?? false,
              clipboardWrite: clipboardWrite ?? false,
              systemKeyCombos: systemKeyCombos ?? false,
            }, null, 2),
          }],
        };
      }

      case "screenshot": {
        await this.ensureExecutor();
        const { save_to_disk } = args as { save_to_disk?: boolean };
        const result = await this.executor!.screenshot();

        let savedPath: string | undefined;
        if (save_to_disk) {
          // Save to temp file
          const fs = await import("fs/promises");
          const path = await import("path");
          const os = await import("os");
          const tmpPath = path.join(os.tmpdir(), `screenshot-${Date.now()}.png`);
          const buffer = Buffer.from(result.data, "base64");
          await fs.writeFile(tmpPath, buffer);
          savedPath = tmpPath;
        }

        return {
          content: [
            { type: "text", text: `Screenshot captured (${result.width}x${result.height})${savedPath ? `\nSaved to: ${savedPath}` : ""}` },
            { type: "image", data: result.data, mimeType: "image/png" },
          ],
        };
      }

      case "zoom": {
        await this.ensureExecutor();
        const { region, save_to_disk } = args as {
          region: [number, number, number, number];
          save_to_disk?: boolean;
        };
        const [x0, y0, x1, y1] = region;
        const result = await this.executor!.zoom({
          x: x0,
          y: y0,
          w: x1 - x0,
          h: y1 - y0,
        });

        return {
          content: [{ type: "image", data: result.data, mimeType: "image/png" }],
        };
      }

      case "left_click":
      case "right_click":
      case "middle_click":
      case "double_click":
      case "triple_click": {
        await this.ensureExecutor();
        const { coordinate, text } = args as { coordinate: [number, number]; text?: string };
        const [x, y] = coordinate;

        const buttonMap: Record<string, string> = {
          left_click: "left",
          right_click: "right",
          middle_click: "center",
          double_click: "left",
          triple_click: "left",
        };

        const clickCountMap: Record<string, number> = {
          left_click: 1,
          right_click: 1,
          middle_click: 1,
          double_click: 2,
          triple_click: 3,
        };

        const modifiers = text ? text.split("+") : undefined;
        await this.executor!.click(x, y, buttonMap[name], clickCountMap[name], modifiers);

        return {
          content: [{ type: "text", text: `${name} at (${x}, ${y})` }],
        };
      }

      case "type": {
        await this.ensureExecutor();
        const { text } = args as { text: string };
        await this.executor!.type(text);
        return {
          content: [{ type: "text", text: `Typed: ${text.length > 50 ? text.slice(0, 50) + "..." : text}` }],
        };
      }

      case "key": {
        await this.ensureExecutor();
        const { text, holdMs } = args as { text: string; holdMs?: number };
        await this.executor!.key(text, holdMs);
        return {
          content: [{ type: "text", text: `Pressed key: ${text}` }],
        };
      }

      case "cursor_position": {
        await this.ensureExecutor();
        const pos = await this.executor!.getCursorPosition();
        return {
          content: [{ type: "text", text: JSON.stringify(pos) }],
        };
      }

      case "mouse_move": {
        await this.ensureExecutor();
        const { coordinate } = args as { coordinate: [number, number] };
        await this.executor!.moveMouse(coordinate[0], coordinate[1]);
        return {
          content: [{ type: "text", text: `Moved to (${coordinate[0]}, ${coordinate[1]})` }],
        };
      }

      case "scroll": {
        await this.ensureExecutor();
        const { coordinate, deltaX, deltaY } = args as {
          coordinate: [number, number];
          deltaX?: number;
          deltaY?: number;
        };
        await this.executor!.scroll(
          coordinate[0],
          coordinate[1],
          deltaX ?? 0,
          deltaY ?? 0
        );
        return {
          content: [{ type: "text", text: `Scrolled at (${coordinate[0]}, ${coordinate[1]}): dx=${deltaX ?? 0}, dy=${deltaY ?? 0}` }],
        };
      }

      case "drag": {
        await this.ensureExecutor();
        const { start, end } = args as {
          start: [number, number];
          end: [number, number];
        };
        await this.executor!.drag(start[0], start[1], end[0], end[1]);
        return {
          content: [{ type: "text", text: `Dragged from (${start[0]}, ${start[1]}) to (${end[0]}, ${end[1]})` }],
        };
      }

      case "get_display_size": {
        await this.ensureExecutor();
        const size = await this.executor!.getDisplaySize();
        return {
          content: [{ type: "text", text: JSON.stringify(size) }],
        };
      }

      case "list_displays": {
        await this.ensureExecutor();
        const displays = await this.executor!.listDisplays();
        return {
          content: [{ type: "text", text: JSON.stringify(displays, null, 2) }],
        };
      }

      case "get_frontmost_app": {
        await this.ensureExecutor();
        const app = await this.executor!.getFrontmostApp();
        return {
          content: [{ type: "text", text: JSON.stringify(app, null, 2) }],
        };
      }

      case "list_installed_apps": {
        const apps = await this.getInstalledApps();
        return {
          content: [{ type: "text", text: JSON.stringify(apps, null, 2) }],
        };
      }

      case "open_app": {
        await this.ensureExecutor();
        const { bundleId } = args as { bundleId: string };
        await this.executor!.openApp(bundleId);
        return {
          content: [{ type: "text", text: `Opened app: ${bundleId}` }],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  private async ensureExecutor() {
    if (!this.executor) {
      this.executor = await createExecutor();
    }
  }

  private async getInstalledApps(): Promise<string[]> {
    try {
      await this.ensureExecutor();
      const apps = await this.executor!.listInstalledApps();
      return apps.map((a) => a.name);
    } catch {
      return [];
    }
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error(`[${SERVER_NAME}] MCP server started`);
  }
}

// Main entry point
async function main() {
  const server = new ComputerUseServer();
  await server.run();
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
