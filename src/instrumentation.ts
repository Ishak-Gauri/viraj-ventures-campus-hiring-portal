/**
 * Runs once when the Next.js server starts.
 * With RUN_WORKER_IN_APP=true the background worker (scoring, AI marking, timer auto-submit)
 * runs inside this same process — so the server needs only ONE PM2 app.
 */
export async function register() {
  // Keep this exact `if` shape: Next.js removes the import from the Edge build because of it.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.RUN_WORKER_IN_APP === "true") {
      const { startWorker } = await import("./worker/runner");
      startWorker({ embedded: true });
    }
  }
}
