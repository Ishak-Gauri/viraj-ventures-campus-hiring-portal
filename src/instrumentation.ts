/**
 * Runs once when the Next.js server starts.
 * With RUN_WORKER_IN_APP=true the background worker (scoring, AI marking, timer auto-submit)
 * runs inside this same process — so the server needs only ONE PM2 app.
 * It also seeds the 4 standard role banks once per database (SEED_ROLE_BANKS=false to skip).
 */
export async function register() {
  // Keep this exact `if` shape: Next.js removes the import from the Edge build because of it.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.RUN_WORKER_IN_APP === "true") {
      const { startWorker } = await import("./worker/runner");
      startWorker({ embedded: true });
    }
    if (process.env.SEED_ROLE_BANKS !== "false") {
      const { seedDefaultRoleBanksOnce } = await import("./lib/default-role-banks");
      // Not awaited: the site starts serving immediately; seeding runs in the background.
      seedDefaultRoleBanksOnce().catch((err) => console.error("[seed] role banks:", err));
    }
  }
}
