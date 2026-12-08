#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:/Applications/Docker.app/Contents/Resources/bin:$HOME/.docker/bin:$HOME/Library/pnpm:$HOME/.local/share/pnpm:$HOME/.volta/bin:$HOME/.fnm/current/bin:$PATH"

# Load nvm if present
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  export NVM_DIR="$HOME/.nvm"
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh" >/dev/null 2>&1 || true
fi

echo "Starting SQL Training Ground..."
node "$SCRIPT_DIR/scripts/launch-app.mjs" --notify
echo ""
echo "SQL Training Ground is running at http://localhost:3000"
echo "You can close this window safely. Use the Power button in the web app (or Stop-Mac.command) to stop."
