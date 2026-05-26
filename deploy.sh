#!/bin/bash
PORT="${1:-8080}"
pkill -f "python3 -m http.server $PORT" 2>/dev/null || true
python3 -m http.server "$PORT"
