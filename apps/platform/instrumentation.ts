/** Runs once when a server instance starts, before it answers requests. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { ensureSchema } = await import('./lib/db/ensure');
    await ensureSchema();
  }
}
