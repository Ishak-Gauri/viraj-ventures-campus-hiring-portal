/**
 * Background worker as its own process (local dev: `npm run dev:all`, or PM2 worker app):
 *   npm run worker
 * On a small server you can instead run it inside the web app with RUN_WORKER_IN_APP=true.
 */
import { startWorker } from "./runner";

startWorker();
