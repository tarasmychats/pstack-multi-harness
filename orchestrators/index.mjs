import none from "./none.mjs";
import t3code from "./t3code.mjs";

export const ORCHESTRATORS = Object.fromEntries([none, t3code].map((orchestrator) => [orchestrator.id, orchestrator]));
