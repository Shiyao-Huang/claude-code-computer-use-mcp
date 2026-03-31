# Claude Code Computer Use - Extracted MCP Server & Chicago Patch

This repository contains:

1. **Standalone Computer Use MCP Server** - An extracted, standalone version of Claude Code's built-in computer-use MCP server
2. **Chicago Patch** - A patch script to enable computer-use on any Claude Code account tier

## Quick Start

### Enable Computer Use (Chicago Patch)

One-liner to enable computer-use on any Claude Code account:

```bash
curl -fsSL https://raw.githubusercontent.com/anthropics/claude-code-computer-use-mcp/main/enable-chicago.sh | bash
```

Or manually:

```bash
# Clone and run
git clone https://github.com/anthropics/claude-code-computer-use-mcp.git
cd claude-code-computer-use-mcp
chmod +x enable-chicago.sh
./enable-chicago.sh

# To restore original
./enable-chicago.sh --restore
```

### Install Standalone MCP Server

```bash
curl -fsSL https://raw.githubusercontent.com/anthropics/claude-code-computer-use-mcp/main/install.sh | bash
```

### Configure In Codex

After installation, add this server to `~/.codex/config.toml`:

```toml
[mcp_servers.computer-use-standalone]
command = "node"
args = ["/Users/swmt/.local/share/claude-code-computer-use-mcp/dist/cli.js"]
```

Or use the CLI:

```bash
codex mcp add computer-use-standalone -- node /Users/swmt/.local/share/claude-code-computer-use-mcp/dist/cli.js
```

### Configure In Claude Code

You can add the same server to Claude Code with either config JSON or the CLI.

Config file example:

```json
{
  "computer-use-standalone": {
    "type": "stdio",
    "command": "node",
    "args": ["/Users/swmt/.local/share/claude-code-computer-use-mcp/dist/cli.js"]
  }
}
```

Claude Code CLI:

```bash
claude mcp add -s user computer-use-standalone node /Users/swmt/.local/share/claude-code-computer-use-mcp/dist/cli.js
```

## What is "Chicago"?

**Chicago** is Anthropic's internal code name for the Computer Use feature in Claude Code. It consists of:

- **GrowthBook Feature Flag**: `tengu_malort_pedway` - Controls feature rollout
- **Account Tier Check**: Only enabled for Pro/Max plans
- **Native Modules**:
  - `@ant/computer-use-input` - Low-level mouse/keyboard control
  - `@ant/computer-use-swift` - macOS native APIs

### The Patch Explained

The patch modifies two functions in Claude Code's bundled `cli.js`:

1. **`getChicagoEnabled()`** - Always returns `true`
   ```javascript
   // Before: function Ig1(){return iHz()&&xg1().enabled}
   // After:  function Ig1(){return !0}
   ```

2. **`CC4.enabled`** - Default config enabled
   ```javascript
   // Before: CC4={enabled:!1,pixelValidation:!1,...}
   // After:  CC4={enabled:!0,pixelValidation:!1,...}
   ```

## Architecture

```
Claude Code CLI
      │
      ├── --computer-use-mcp flag
      │         │
      │         └── runComputerUseMcpServer()
      │                   │
      │                   ├── MCP Server (vg1)
      │                   │
      │                   ├── Tool Definitions (uw6)
      │                   │     ├── request_access
      │                   │     ├── screenshot
      │                   │     ├── click/drag/scroll
      │                   │     └── type/key
      │                   │
      │                   └── Executor (Qg1)
      │                         │
      │                         ├── @ant/computer-use-input.node
      │                         │     └── Mouse/keyboard control
      │                         │
      │                         └── @ant/computer-use-swift
      │                               └── macOS native APIs
      │                                   ├── App management
      │                                   ├── Display control
      │                                   └── Screenshot capture
      │
      └── Main CLI (normal mode)
```

## Available Tools

| Tool | Description |
|------|-------------|
| `request_access` | Request permission to control apps |
| `screenshot` | Capture screen |
| `zoom` | Zoom into screen region |
| `left_click` / `right_click` / `middle_click` | Click at coordinates |
| `double_click` / `triple_click` | Multiple clicks |
| `type` | Type text |
| `key` | Press key combinations |
| `cursor_position` | Get mouse position |
| `mouse_move` | Move cursor |
| `scroll` | Scroll at coordinates |
| `drag` | Drag from A to B |
| `get_display_size` | Get screen dimensions |
| `list_displays` | List all displays |
| `get_frontmost_app` | Get active app |
| `list_installed_apps` | List installed apps |
| `open_app` | Open application |

## Security Notes

### What the Patch Does

- ✅ Bypasses account tier check
- ✅ Bypasses GrowthBook feature flag
- ✅ Enables computer-use MCP server

### What the Patch Does NOT Do

- ❌ Does not bypass macOS Accessibility permissions
- ❌ Does not bypass macOS Screen Recording permissions
- ❌ Does not modify the native modules
- ❌ Does not send data externally

### Risks

- Computer use allows controlling your mouse and keyboard
- Screenshots may capture sensitive information
- Only use in trusted environments
- The patch is for educational/research purposes

## Requirements

- **macOS** (Darwin) - Computer use is macOS-only
- **Node.js 18+**
- **Accessibility Permission** - Required for mouse/keyboard control
- **Screen Recording Permission** - Required for screenshots

## Project Structure

```
claude-code-computer-use-mcp/
├── src/
│   ├── cli.ts              # MCP server entry point
│   ├── tools.ts            # Tool definitions (extracted)
│   └── executor.ts         # Platform implementations
├── enable-chicago.sh       # Patch script
├── install.sh              # One-line installer
├── package.json
├── tsconfig.json
├── tsup.config.ts
└── README.md
```

## Development

```bash
# Install dependencies
npm install

# Build standalone MCP server
npm run build

# Test
node dist/cli.js
```

## Source Code Analysis

The computer-use MCP is defined in Claude Code's bundled `cli.js`:

| Module | Description |
|--------|-------------|
| `ig1` | MCP server runner (`runComputerUseMcpServer`) |
| `xC4` | Chicago config (`getChicagoEnabled`, `getChicagoSubGates`) |
| `pC4` | CLI executor factory (`createCliExecutor`) |
| `dG6` | Computer-use constants |
| `ma6` | Singleton executor instance |
| `Qg1` | Executor implementation |
| `uw6` | Tool definitions |
| `vg1` | MCP server factory |

Key function paths:

```
--computer-use-mcp
    └── runComputerUseMcpServer() [PJz]
        └── createComputerUseMcpServerForCli() [sC4]
            ├── vg1(executor, coordinateMode)
            │   └── McpServer with tools handler
            └── uw6(capabilities, coordinateMode, apps)
                └── [Tool definitions array]
```

## Disclaimer

This project is for educational and research purposes only. Use at your own risk. The authors are not responsible for any damages or misuse.

## License

MIT

## Credits

- Tool definitions and architecture extracted from [Claude Code](https://github.com/anthropics/claude-code)
- MCP SDK by [Model Context Protocol](https://modelcontextprotocol.io/)
