#!/bin/zsh
# Double-click to start Bus Co-Pilot and open it in the browser. Keep this window open.
cd "$(dirname "$0")"
if ! .venv/bin/python -c "import fastapi, uvicorn, pandas" 2>/dev/null; then
  echo "First run: setting up. This needs internet and takes a minute."
  python3 -m venv --clear .venv && .venv/bin/python -m pip install -q -r requirements.txt || { echo "Setup failed."; read -k1; exit 1; }
fi
if [ ! -d frontend/node_modules ]; then
  echo "Installing frontend dependencies..."
  (cd frontend && npm install) || { echo "npm install failed."; read -k1; exit 1; }
fi
# Rebuild automatically if dist is missing OR any source file is newer than dist/index.html
if [ ! -f frontend/dist/index.html ] || [ -n "$(find frontend/src frontend/index.html frontend/package.json -newer frontend/dist/index.html 2>/dev/null | head -n 1)" ]; then
  echo "Building latest frontend..."
  (cd frontend && npm run build) || { echo "npm run build failed."; read -k1; exit 1; }
fi
if curl -s -o /dev/null http://localhost:8540; then
  open http://localhost:8540
  echo "The website is already running."
  exit 0
fi
(until curl -s -o /dev/null http://localhost:8540; do sleep .3; done; open http://localhost:8540) &
exec .venv/bin/python server.py
