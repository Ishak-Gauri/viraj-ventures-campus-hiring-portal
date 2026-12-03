# Deploying — dev server (devexam.viraajventures.com)

| | |
|---|---|
| Server folder | `/home/dev/devexam.viraajventures.com` |
| URL | https://devexam.viraajventures.com |
| Port | 4044 |
| PM2 apps | `dev.devexam.viraajventures.com` (website) and `dev.devexam.viraajventures.com-worker` (scoring / AI) |
| Branch | `dev` → deploys automatically after CI passes |

How it works: push to `dev` → GitHub Actions runs **Build & test** → if green, it SSHes into the
server and runs `deploy/deploy.sh dev` (git pull → npm ci → prisma migrate deploy → build → pm2 reload → health check).

`main` → production works the same way once the `PROD_*` secrets exist (see the bottom of this file).
