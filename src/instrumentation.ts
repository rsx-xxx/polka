export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.POLKA_COVER_WORKER !== "off") {
    const { startCoverWorker } = await import("@/lib/cover-worker");
    startCoverWorker();
  }
  if (process.env.POLKA_RULES_WORKER === "off") return;
  const { startRulesWorker } = await import("@/lib/rules-worker");
  startRulesWorker();
}
