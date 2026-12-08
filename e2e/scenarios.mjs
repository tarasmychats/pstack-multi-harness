/**
 * A scenario is one skill run for real in a harness, plus the skills it must load on the way.
 * `expect` is the claim under test: the listed skills' instructions reached the model. A skill that
 * answers on its own without loading them fails, however good the answer reads.
 *
 * The questions fit any repository. `--question "<text>"` asks something specific instead.
 */
export const SCENARIOS = [
  {
    id: "teach",
    skill: "teach",
    question: "the most important flow in this repository: how it works, and why it is built this way",
    expect: ["how", "why"],
    expectSubagent: true,
  },
  {
    id: "how",
    skill: "how",
    question: "how does the most important flow in this repository work?",
    expect: [],
    expectSubagent: true,
  },
];
