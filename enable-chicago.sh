#!/bin/bash
#
# Claude Code Computer Use (Chicago) Enabler
#
# Enables the "computer-use" MCP server by bypassing:
# 1. Account tier check (pro/max)
# 2. GrowthBook feature flag (tengu_malort_pedway)
#
# Usage:
#   ./enable-chicago.sh          # Apply patch
#   ./enable-chicago.sh --restore # Restore original
#
# One-liner:
#   curl -fsSL https://raw.githubusercontent.com/anthropics/claude-code-computer-use-mcp/main/enable-chicago.sh | bash
#

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log_info() { echo -e "${GREEN}[+]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[*]${NC} $1"; }
log_error() { echo -e "${RED}[-]${NC} $1"; }

# Find Claude Code cli.js
find_cli_path() {
    # Try fnm multisHELL path from current session
    if [[ -n "${FNM_MULTISHELL_PATH:-}" ]]; then
        local path="${FNM_MULTISHELL_PATH}/lib/node_modules/@anthropic-ai/claude-code/cli.js"
        if [[ -f "$path" ]]; then
            echo "$path"
            return 0
        fi
    fi

    # Try common global paths
    local paths=(
        "/usr/local/lib/node_modules/@anthropic-ai/claude-code/cli.js"
        "/usr/lib/node_modules/@anthropic-ai/claude-code/cli.js"
        "/opt/homebrew/lib/node_modules/@anthropic-ai/claude-code/cli.js"
        "$HOME/.npm-global/lib/node_modules/@anthropic-ai/claude-code/cli.js"
    )

    for p in "${paths[@]}"; do
        if [[ -f "$p" ]]; then
            echo "$p"
            return 0
        fi
    done

    # Try to find via which
    if command -v claude &> /dev/null; then
        local claude_bin=$(which claude)
        local dir=$(dirname "$claude_bin")
        local path="${dir}/lib/node_modules/@anthropic-ai/claude-code/cli.js"
        if [[ -f "$path" ]]; then
            echo "$path"
            return 0
        fi
    fi

    log_error "Could not find Claude Code cli.js"
    log_info "Please specify manually: CLI_PATH=/path/to/cli.js $0"
    exit 1
}

# Restore from backup
restore_backup() {
    local cli_path="$1"
    local backup_path="${cli_path}.backup"

    if [[ -f "$backup_path" ]]; then
        cp "$backup_path" "$cli_path"
        log_info "Restored from backup: $backup_path"
        log_info "Restart Claude Code to apply changes."
        exit 0
    else
        log_error "No backup found at: $backup_path"
        exit 1
    fi
}

# Apply patches
apply_patches() {
    local cli_path="$1"
    local backup_path="${cli_path}.backup"

    # Create backup
    if [[ ! -f "$backup_path" ]]; then
        cp "$cli_path" "$backup_path"
        log_info "Created backup: $backup_path"
    else
        log_warn "Backup already exists: $backup_path"
    fi

    # Read file
    local content
    content=$(cat "$cli_path")

    local patched=0

    # Patch 1: getChicagoEnabled() -> true
    # Original: function Ig1(){return iHz()&&xg1().enabled}
    # Patched:  function Ig1(){return !0}
    if echo "$content" | grep -qF 'function Ig1(){return iHz()&&xg1().enabled}'; then
        content=$(echo "$content" | sed 's/function Ig1(){return iHz()&&xg1().enabled}/function Ig1(){return !0}/g')
        log_info "Patched: getChicagoEnabled() -> true"
        patched=$((patched + 1))
    else
        log_warn "Pattern 1 not found (may already be patched)"
    fi

    # Patch 2: CC4.enabled -> true
    # Original: CC4={enabled:!1,pixelValidation:!1
    # Patched:  CC4={enabled:!0,pixelValidation:!1
    if echo "$content" | grep -qF 'CC4={enabled:!1,pixelValidation:!1'; then
        content=$(echo "$content" | sed 's/CC4={enabled:!1,pixelValidation:!1/CC4={enabled:!0,pixelValidation:!1/g')
        log_info "Patched: CC4.enabled -> true"
        patched=$((patched + 1))
    else
        log_warn "Pattern 2 not found (may already be patched)"
    fi

    if [[ $patched -eq 0 ]]; then
        log_error "No patches applied! Pattern may have changed."
        log_info "Claude Code version may have updated."
        exit 1
    fi

    # Write patched file
    echo "$content" > "$cli_path"
    log_info "Patch applied successfully!"
    log_warn "Restart Claude Code to use computer-use feature."
    log_warn "To restore: $0 --restore"
}

# Main
main() {
    local cli_path="${CLI_PATH:-}"

    if [[ -z "$cli_path" ]]; then
        cli_path=$(find_cli_path)
    fi

    log_info "Found Claude Code at: $cli_path"

    if [[ "${1:-}" == "--restore" ]]; then
        restore_backup "$cli_path"
    fi

    apply_patches "$cli_path"
}

main "$@"
