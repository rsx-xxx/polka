import { runRulesScanBatch } from "@/lib/rules-scan";

const TICK_MS = 30_000;
const FIRST_RUN_DELAY_MS = 20_000;

let started = false;

/** Background backfill: keeps rulebook and player-aid discovery running for every game on every shelf. */
export function startRulesWorker(): void {
  if (started) return;
  started = true;

  const tick = () => {
    runRulesScanBatch().catch((err) => console.error("[rules-worker] batch failed", err));
  };

  setTimeout(tick, FIRST_RUN_DELAY_MS).unref();
  setInterval(tick, TICK_MS).unref();
}
