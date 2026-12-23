#!/bin/zsh
# Double-click to open the driving simulator in your browser.
cd "$(dirname "$0")"
[ -s "$HOME/.nvm/nvm.sh" ] && source "$HOME/.nvm/nvm.sh" >/dev/null
[ -d node_modules ] || npm install
if curl -s -o /dev/null http://127.0.0.1:5199/; then open http://127.0.0.1:5199/; else npx vite --port 5199 --strictPort --open; fi
