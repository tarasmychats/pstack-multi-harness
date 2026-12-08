/**
 * The Cursor vocabulary pstack is written in. Each entry is one name or feature that means
 * something only inside Cursor. Every harness must say what each one becomes there (or declare it
 * native with `null`), so a new upstream skill that uses a known name is covered on the day it
 * lands, and a new name fails the build until someone maps it.
 *
 * `detect` runs against one markdown file after patches. Keep the patterns narrow: a false hit only
 * adds a harmless note, but a broad pattern adds it to every file.
 */
export const LEXICON = [
  { id: "task", label: "`Task`", detect: /`Task`|\bTask (tool|subagent|call|spawn)/ },
  // Not a Cursor name, but a harness can need telling that a skill's request for one is a real request.
  { id: "subagents", label: "subagents", detect: /\bsub-?agents?\b/i },
  { id: "generalPurpose", label: "`generalPurpose`", detect: /generalPurpose/ },
  { id: "potetoAgent", label: "`poteto-agent`", detect: /poteto-agent/ },
  { id: "commentSicko", label: "`comment-sicko`", detect: /comment-sicko|Comment Sicko/ },
  { id: "readonly", label: "`readonly`", detect: /readonly: (true|false)|\breadonly (judge|subagent|strips)|readonly\/Ask/ },
  { id: "environment", label: '`environment: "cloud"`', detect: /environment: "(cloud|local)"|cloud_base_branch/ },
  { id: "background", label: "`run_in_background`", detect: /run_in_background/ },
  { id: "resume", label: "`resume`", detect: /`resume`|\b[Rr]esume (an existing|one|a) subagent|resume one only/ },
  { id: "fileAttachments", label: "`file_attachments`", detect: /file_attachments/ },
  { id: "askQuestion", label: "`AskQuestion`", detect: /AskQuestion/ },
  { id: "todolist", label: "todolist", detect: /\btodo ?list\b/i },
  {
    id: "modelSlugs",
    label: "model slugs",
    detect: /\b(claude|gemini|gpt|grok)-[a-z]*-?\d|inherit-parent|\bOpus 5\.5\b|\bFable 5\.2\b/,
  },
  { id: "modelsRule", label: "`pstack-models.mdc`", detect: /pstack-models\.mdc/ },
  { id: "cursorSkillsPath", label: "`.cursor/skills/`", detect: /\.cursor\/skills/ },
  { id: "cursorPluginsPath", label: "`~/.cursor/plugins/`", detect: /\.cursor\/plugins|\.cursor-plugin/ },
  { id: "cursorRules", label: "`.cursor/rules/`", detect: /\.cursor\/rules\/(?!pstack-models)|always-applied rule/ },
  { id: "transcripts", label: "agent transcripts", detect: /agent-transcripts|\.cursor\/projects/ },
  { id: "bugbot", label: "Bugbot", detect: /Bugbot/ },
  { id: "automations", label: "Cursor Automations", detect: /Cursor [Aa]utomation|cursor\.(sh|com)\/automations|SendToUser/ },
  { id: "cloudAgent", label: "cloud agents", detect: /[Cc]loud [Aa]gent/ },
  { id: "prTool", label: "the built-in PR tool", detect: /built-in PR tool/ },
  { id: "cursorProject", label: "Cursor Projects", detect: /Cursor Project|Project worker/ },
  { id: "loop", label: "`/loop`", detect: /(^|[^\w/])\/loop\b/ },
  { id: "watchPr", label: "`watch-pr`", detect: /watch-pr/ },
  { id: "imageGen", label: "the image-generation tool", detect: /image-generation tool|GenerateImage/ },
  { id: "teamKit", label: "`cursor-team-kit`", detect: /cursor-team-kit/ },
  { id: "visualize", label: "`/visualize`", detect: /\/visualize\b/ },
  { id: "createSkill", label: "`create-skill`", detect: /`create-skill`/ },
];

export const LEXICON_IDS = LEXICON.map((term) => term.id);

export function detectTerms(text) {
  return LEXICON.filter((term) => term.detect.test(text)).map((term) => term.id);
}

/**
 * Any mention of Cursor the lexicon does not explain. The build prints these so a new Cursor-only
 * feature in an upstream update is seen instead of shipped unmapped.
 */
const KNOWN_CURSOR_PROSE = [
  /Cursor's built-in babysit skill/,
  /Cursor's built-in `create-skill`/,
  /Cursor's (skills docs|docs list Custom Modes|Plan Mode|own skill for the same job)/,
  /Cursor's built-in for authoring/,
  /Cursor also exposes a models API/,
  /Cursor (names|features|subagents|built-ins)/,
  /Cursor-only feature/,
  /cursor\.com\/docs/,
  /cursor\/plugins/,
  /cursor-plugins/,
  /\.cursor\/worktrees/,
  /Cursor's `\/loop`/,
  /Application Support\/Cursor/,
];

export function unexplainedCursorMentions(text) {
  const covered = [...LEXICON.map((term) => term.detect), ...KNOWN_CURSOR_PROSE];
  return text
    .split("\n")
    .filter((line) => /cursor/i.test(line))
    .filter((line) => !covered.some((pattern) => pattern.test(line)));
}
