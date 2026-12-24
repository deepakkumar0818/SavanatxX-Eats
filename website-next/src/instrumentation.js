/** Next.js runs this once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build') return;
  const { connectDB } = await import('./server/config/db.js');
  const { startScheduler } = await import('./server/services/scheduler.js');
  connectDB();
  startScheduler();
}
