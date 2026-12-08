import claudeCode from "./claude-code.mjs";
import codex from "./codex.mjs";
import grokBuild from "./grok-build.mjs";

/** Adding a harness: write its module next to these, then add it here and to config/pstack.config.json. */
export const HARNESSES = Object.fromEntries([claudeCode, codex, grokBuild].map((harness) => [harness.id, harness]));
