// PM2 apps for PRODUCTION (fill in when you set up the live site).
// Set PM2_NAME and PORT in the server's shell or change the defaults below.
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const NAME = process.env.PM2_NAME || "prod.exam.viraajventures.com";
const PORT = process.env.PORT || "4045";

module.exports = {
  apps: [
    {
      name: NAME,
      cwd: ROOT,
      script: "node_modules/next/dist/bin/next",
      args: `start -p ${PORT}`,
      exec_mode: "cluster",
      instances: 2,
      max_memory_restart: "1G",
      env: { NODE_ENV: "production", PORT },
      kill_timeout: 10000,
      time: true,
    },
    {
      name: `${NAME}-worker`,
      cwd: ROOT,
      script: "node_modules/tsx/dist/cli.mjs",
      args: "--env-file=.env src/worker/index.ts",
      exec_mode: "fork",
      instances: 2, // jobs are claimed with SKIP LOCKED, so 2 workers are safe
      max_memory_restart: "512M",
      env: { NODE_ENV: "production" },
      kill_timeout: 35000,
      time: true,
    },
  ],
};
