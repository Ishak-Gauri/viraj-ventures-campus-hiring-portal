// PM2 production config for your VPS:
//   npm ci && npm run build && npx prisma migrate deploy
//   pm2 start ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: "recruit-web",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3000", // Next.js reads .env automatically
      exec_mode: "cluster",
      instances: "max", // one Node process per CPU core, sharing port 3000
      max_memory_restart: "1G",
      env: { NODE_ENV: "production" },
      kill_timeout: 10000,
    },
    {
      name: "recruit-worker",
      script: "node_modules/tsx/dist/cli.mjs",
      args: "--env-file=.env src/worker/index.ts",
      exec_mode: "fork",
      instances: 2, // safe to run several: jobs are claimed with SKIP LOCKED
      max_memory_restart: "512M",
      env: { NODE_ENV: "production" },
      kill_timeout: 35000,
    },
  ],
};
