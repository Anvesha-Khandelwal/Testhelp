#!/bin/zsh
# Start Career Line Coaching — Student & Institute Management System
# Usage: ./start.sh [port]
#
# Default port: 4000
# Default admin login: admin / Admin@123  (change on first login)

set -e
PORT=${1:-4000}
export PORT=$PORT

SCRIPT_DIR="${0:A:h}"
SERVER="$SCRIPT_DIR/erp-server"

echo ""
echo "  ╔══════════════════════════════════════════════════════╗"
echo "  ║   Career Line Coaching — Student & Institute System  ║"
echo "  ╚══════════════════════════════════════════════════════╝"
echo ""

# Check Node.js
if ! command -v node &>/dev/null; then
  echo "  ✗ Node.js not found. Install from https://nodejs.org (v18+)"
  exit 1
fi
NODE_VER=$(node -e "process.stdout.write(process.version)")
echo "  ✓ Node.js $NODE_VER"

# Install dependencies if needed
if [ ! -d "$SERVER/node_modules" ]; then
  echo "  Installing server dependencies (first run)…"
  (cd "$SERVER" && npm install --silent)
fi

# Build client if dist is missing
if [ ! -d "$SCRIPT_DIR/erp-client/dist" ]; then
  echo "  Building frontend (first run)…"
  if [ ! -d "$SCRIPT_DIR/erp-client/node_modules" ]; then
    (cd "$SCRIPT_DIR/erp-client" && npm install --silent 2>/dev/null && npm approve-scripts --all 2>/dev/null; npm run build --silent)
  else
    (cd "$SCRIPT_DIR/erp-client" && npm run build --silent)
  fi
fi

echo ""
echo "  Starting server on port $PORT…"
echo "  Open: http://localhost:$PORT"
echo "  Default login: admin / Admin@123"
echo "  Press Ctrl+C to stop."
echo ""

cd "$SERVER"
node src/server.js
