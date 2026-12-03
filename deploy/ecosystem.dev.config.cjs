// PM2 apps for the DEV server: https://devexam.viraajventures.com  (port 4044)
// Used by deploy/deploy.sh — `pm2 startOrReload deploy/ecosystem.dev.config.cjs`
// (PM2 only treats a file as a config when its name ends with ".config.cjs" — keep this name.)
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const NAME = process.env.PM2_NAME || "dev.devexam.viraajventures.com";
const PORT = process.env.PORT || "4044";

module.exports = {
  apps: [
    {
      name: NAME,
      cwd: ROOT,
      script: "node_modules/next/dist/bin/next",
      args: `start -p ${PORT}`,
      exec_mode: "fork", // shared VPS: one process is enough for dev
      instances: 1,
      max_memory_restart: "700M",
      env: { NODE_ENV: "production", PORT },
      kill_timeout: 10000,
      time: true,
    },
    {
      name: `${NAME}-worker`, // scoring, AI evaluation, timer sweep
      cwd: ROOT,
      script: "node_modules/tsx/dist/cli.mjs",
      args: "--env-file=.env src/worker/index.ts",
      exec_mode: "fork",
      instances: 1,
      max_memory_restart: "400M",
      env: { NODE_ENV: "production" },
      kill_timeout: 35000,
      time: true,
    },
  ],
};
