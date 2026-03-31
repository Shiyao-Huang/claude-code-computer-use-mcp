/**
 * Tool definitions for Computer Use MCP Server
 * Extracted from Claude Code's internal implementation
 */

interface CoordinateSchema {
  type: "array";
  items: { type: "number" };
  minItems: 2;
  maxItems: 2;
  description: string;
}

interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required: string[];
  };
}

function getCoordinateSchema(coordinateMode: string): CoordinateSchema {
  return {
    type: "array",
    items: { type: "number" },
    minItems: 2,
    maxItems: 2,
    description: `(x, y): ${coordinateMode === "pixels" ? "Pixels from top-left corner" : "Normalized coordinates (0-1)"}`,
  };
}

export function getToolDefinitions(
  installedApps: string[],
  screenshotFiltering: boolean
): ToolDefinition[] {
  const coordinateSchema = getCoordinateSchema("pixels");

  const modifierDescription =
    'Modifier keys to hold during the click (e.g. "shift", "ctrl+shift"). Supports the same syntax as the key tool.';

  const appsDescription =
    installedApps.length > 0
      ? ` Available applications on this machine: ${installedApps.join(", ")}.`
      : "";

  const screenshotDescription = screenshotFiltering
    ? "Take a screenshot of the primary display. Applications not in the session allowlist are excluded at the compositor level — only granted apps and the desktop are visible."
    : "Take a screenshot of the primary display. On this platform, screenshots are NOT filtered — all open windows are visible. Input actions targeting apps not in the session allowlist are rejected.";

  return [
    // === request_access ===
    {
      name: "request_access",
      description:
        "Request user permission to control a set of applications for this session. Must be called before any other tool in this server. The user sees a single dialog listing all requested apps and either allows the whole set or denies it. Call this again mid-session to add more apps; previously granted apps remain granted. Returns the granted apps, denied apps, and screenshot filtering capability.",
      inputSchema: {
        type: "object",
        properties: {
          apps: {
            type: "array",
            items: { type: "string" },
            description: `Application display names (e.g. "Slack", "Calendar") or bundle identifiers (e.g. "com.tinyspeck.slackmacgap"). Display names are resolved case-insensitively against installed apps.${appsDescription}`,
          },
          reason: {
            type: "string",
            description:
              "One-sentence explanation shown to the user in the approval dialog. Explain the task, not the mechanism.",
          },
          clipboardRead: {
            type: "boolean",
            description:
              "Also request permission to read the user's clipboard (separate checkbox in the dialog).",
          },
          clipboardWrite: {
            type: "boolean",
            description:
              "Also request permission to write the user's clipboard. When granted, multi-line `type` calls use the clipboard fast path.",
          },
          systemKeyCombos: {
            type: "boolean",
            description:
              "Also request permission to send system-level key combos (quit app, switch app, lock screen). Without this, those specific combos are blocked.",
          },
        },
        required: ["apps", "reason"],
      },
    },

    // === screenshot ===
    {
      name: "screenshot",
      description:
        screenshotDescription +
        " Returns an error if the allowlist is empty. The returned image is what subsequent click coordinates are relative to.",
      inputSchema: {
        type: "object",
        properties: {
          save_to_disk: {
            type: "boolean",
            description:
              "Save the image to disk so it can be attached to a message for the user. Returns the saved path in the tool result. Only set this when you intend to share the image — screenshots you're just looking at don't need saving.",
          },
        },
        required: [],
      },
    },

    // === zoom ===
    {
      name: "zoom",
      description:
        "Take a higher-resolution screenshot of a specific region of the last full-screen screenshot. Use this liberally to inspect small text, button labels, or fine UI details that are hard to read in the downsampled full-screen image. IMPORTANT: Coordinates in subsequent click calls always refer to the full-screen screenshot, never the zoomed image. This tool is read-only for inspecting detail.",
      inputSchema: {
        type: "object",
        properties: {
          region: {
            type: "array",
            items: { type: "integer" },
            minItems: 4,
            maxItems: 4,
            description:
              "(x0, y0, x1, y1): Rectangle to zoom into, in the coordinate space of the most recent full-screen screenshot. x0,y0 = top-left, x1,y1 = bottom-right.",
          },
          save_to_disk: {
            type: "boolean",
            description:
              "Save the image to disk so it can be attached to a message for the user. Returns the saved path in the tool result. Only set this when you intend to share the image.",
          },
        },
        required: ["region"],
      },
    },

    // === left_click ===
    {
      name: "left_click",
      description:
        "Left-click at the given coordinates. The frontmost application must be in the session allowlist at the time of this call, or this tool returns an error and does nothing.",
      inputSchema: {
        type: "object",
        properties: {
          coordinate: coordinateSchema,
          text: { type: "string", description: modifierDescription },
        },
        required: ["coordinate"],
      },
    },

    // === double_click ===
    {
      name: "double_click",
      description:
        "Double-click at the given coordinates. Selects a word in most text editors. The frontmost application must be in the session allowlist at the time of this call, or this tool returns an error and does nothing.",
      inputSchema: {
        type: "object",
        properties: {
          coordinate: coordinateSchema,
          text: { type: "string", description: modifierDescription },
        },
        required: ["coordinate"],
      },
    },

    // === triple_click ===
    {
      name: "triple_click",
      description:
        "Triple-click at the given coordinates. Selects a line in most text editors. The frontmost application must be in the session allowlist at the time of this call, or this tool returns an error and does nothing.",
      inputSchema: {
        type: "object",
        properties: {
          coordinate: coordinateSchema,
          text: { type: "string", description: modifierDescription },
        },
        required: ["coordinate"],
      },
    },

    // === right_click ===
    {
      name: "right_click",
      description:
        "Right-click at the given coordinates. Opens a context menu in most applications. The frontmost application must be in the session allowlist at the time of this call, or this tool returns an error and does nothing.",
      inputSchema: {
        type: "object",
        properties: {
          coordinate: coordinateSchema,
          text: { type: "string", description: modifierDescription },
        },
        required: ["coordinate"],
      },
    },

    // === middle_click ===
    {
      name: "middle_click",
      description:
        "Middle-click (scroll-wheel click) at the given coordinates. The frontmost application must be in the session allowlist at the time of this call, or this tool returns an error and does nothing.",
      inputSchema: {
        type: "object",
        properties: {
          coordinate: coordinateSchema,
          text: { type: "string", description: modifierDescription },
        },
        required: ["coordinate"],
      },
    },

    // === type ===
    {
      name: "type",
      description:
        "Type text into whatever currently has keyboard focus. The frontmost application must be in the session allowlist at the time of this call, or this tool returns an error and does nothing. Newlines are supported. For keyboard shortcuts use `key` instead.",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string", description: "Text to type." },
        },
        required: ["text"],
      },
    },

    // === key ===
    {
      name: "key",
      description:
        'Press a key or key combination (e.g. "return", "escape", "cmd+a", "ctrl+shift+tab"). The frontmost application must be in the session allowlist at the time of this call, or this tool returns an error and does nothing. ' +
        "System-level combos (quit app, switch app, lock screen) require the `systemKeyCombos` grant — without it they return an error. All other combos work.",
      inputSchema: {
        type: "object",
        properties: {
          text: {
            type: "string",
            description:
              'Modifiers joined with "+", e.g. "cmd+shift+a". Valid modifiers: shift, ctrl, alt, cmd, fn, opt. Valid keys: a-z, 0-9, f1-f20, return, enter, tab, escape, esc, space, backspace, delete, home, end, up, down, left, right, pageup, pagedown, capslock, numlock, insert.',
          },
          holdMs: {
            type: "integer",
            description:
              "Optional duration in milliseconds to hold the key down before releasing.",
          },
        },
        required: ["text"],
      },
    },

    // === cursor_position ===
    {
      name: "cursor_position",
      description:
        "Get the current cursor position in screen coordinates. Returns {x, y} object.",
      inputSchema: {
        type: "object",
        properties: {},
        required: [],
      },
    },

    // === mouse_move ===
    {
      name: "mouse_move",
      description:
        "Move the mouse cursor to the given coordinates without clicking.",
      inputSchema: {
        type: "object",
        properties: {
          coordinate: coordinateSchema,
        },
        required: ["coordinate"],
      },
    },

    // === scroll ===
    {
      name: "scroll",
      description:
        "Scroll the content under the cursor. Positive deltaY scrolls up, negative scrolls down. Positive deltaX scrolls right, negative scrolls left.",
      inputSchema: {
        type: "object",
        properties: {
          coordinate: coordinateSchema,
          deltaX: {
            type: "integer",
            description:
              "Horizontal scroll amount. Positive scrolls right, negative scrolls left.",
          },
          deltaY: {
            type: "integer",
            description:
              "Vertical scroll amount. Positive scrolls up, negative scrolls down.",
          },
        },
        required: ["coordinate"],
      },
    },

    // === drag ===
    {
      name: "drag",
      description:
        "Drag from start coordinate to end coordinate. Holds left mouse button down at start, moves to end, then releases.",
      inputSchema: {
        type: "object",
        properties: {
          start: {
            type: "array",
            items: { type: "number" },
            minItems: 2,
            maxItems: 2,
            description: "(x, y): Starting coordinate",
          },
          end: {
            type: "array",
            items: { type: "number" },
            minItems: 2,
            maxItems: 2,
            description: "(x, y): Ending coordinate",
          },
        },
        required: ["start", "end"],
      },
    },

    // === get_display_size ===
    {
      name: "get_display_size",
      description:
        "Get the dimensions of the primary display. Returns {width, height, scaleFactor}.",
      inputSchema: {
        type: "object",
        properties: {},
        required: [],
      },
    },

    // === list_displays ===
    {
      name: "list_displays",
      description: "List all connected displays with their dimensions.",
      inputSchema: {
        type: "object",
        properties: {},
        required: [],
      },
    },

    // === get_frontmost_app ===
    {
      name: "get_frontmost_app",
      description:
        "Get information about the currently frontmost application. Returns {bundleId, name} or null.",
      inputSchema: {
        type: "object",
        properties: {},
        required: [],
      },
    },

    // === list_installed_apps ===
    {
      name: "list_installed_apps",
      description:
        "List all installed applications on the system. Returns array of {bundleId, name}.",
      inputSchema: {
        type: "object",
        properties: {},
        required: [],
      },
    },

    // === open_app ===
    {
      name: "open_app",
      description: "Open an application by its bundle identifier.",
      inputSchema: {
        type: "object",
        properties: {
          bundleId: {
            type: "string",
            description: 'Bundle identifier, e.g. "com.apple.Safari"',
          },
        },
        required: ["bundleId"],
      },
    },
  ];
}
