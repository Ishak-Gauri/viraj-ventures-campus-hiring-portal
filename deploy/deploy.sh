#!/usr/bin/env bash
# Deploy the app on the server. Run by GitHub Actions over SSH, or by hand:
#   bash /home/dev/devexam.viraajventures.com/deploy/deploy.sh dev
set -Eeuo pipefail

BRANCH="${1:-dev}"
APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
ECOSYSTEM="${ECOSYSTEM:-deploy/ecosystem.dev.config.cjs}"

# Non-interactive SSH does not load nvm — load it if present.
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"

cd "$APP_DIR"
echo "▶ Deploying branch '$BRANCH' in $APP_DIR"
echo "  node $(node -v) · npm $(npm -v) · pm2 $(pm2 -v)"

if [ ! -f .env ]; then
  echo "✖ .env is missing in $APP_DIR — create it first (see deploy/README-deploy.md)."
  exit 1
fi

echo "▶ Getting latest code"
git fetch --prune origin "$BRANCH"
git checkout -q "$BRANCH" 2>/dev/null || git checkout -q -b "$BRANCH" "origin/$BRANCH"
git reset --hard "origin/$BRANCH"
echo "  now at $(git log -1 --format='%h %s')"

echo "▶ Installing packages"
npm ci --no-audit --no-fund

echo "▶ Updating database (migrations only — data is kept)"
npx prisma migrate deploy

echo "▶ Building"
npm run build

echo "▶ Restarting app + worker"
pm2 startOrReload "$ECOSYSTEM" --update-env
pm2 save >/dev/null

echo "▶ Health check"
PORT="$(grep -E '^PORT=' .env | cut -d= -f2 | tr -d '"' || true)"
PORT="${PORT:-4044}"
for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
    echo "✔ Deployed $(git log -1 --format='%h') — app is healthy on port ${PORT}"
    exit 0
  fi
  sleep 2
done
echo "✖ App did not answer on port ${PORT}. Last logs:"
pm2 logs "${PM2_NAME:-dev.devexam.viraajventures.com}" --nostream --lines 60 || true
exit 1
