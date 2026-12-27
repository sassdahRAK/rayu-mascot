#!/bin/sh
# Serve the Rayu 3D Mascot Studio locally (ES modules need http://, not file://).
# Usage: ./serve.sh [port]      (default port 8787)
cd "$(dirname "$0")" || exit 1
PORT="${1:-8787}"
echo "RAYU · 3D Mascot Studio → http://127.0.0.1:$PORT/"
exec python3 -m http.server "$PORT" --bind 127.0.0.1
