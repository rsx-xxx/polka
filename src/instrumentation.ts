export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.POLKA_RULES_WORKER === "off") return;
  const { startRulesWorker } = await import("@/lib/rules-worker");
  startRulesWorker();
}
