#!/bin/bash
PORT="${1:-8080}"
DIR="$(cd "$(dirname "$0")" && pwd)"
pkill -f "python3 -u -c 'import http.server'" 2>/dev/null || true

python3 -u -c "
import http.server, os
os.chdir('$DIR')

class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        super().end_headers()

http.server.HTTPServer(('0.0.0.0', $PORT), NoCacheHandler).serve_forever()
"
