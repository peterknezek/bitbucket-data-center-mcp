/**
 * The single source of the PR description rule: the template, the guidance shown to the model, and
 * the check that the tools run before saving a description.
 *
 * The template comes from the `show-me` skill by Dex Horthy (HumanLayer), via Matt Pocock's `pr` skill.
 */

const FENCE = "```";

export const PR_DESCRIPTION_TEMPLATE = [
  "## Summary",
  "",
  "<tree, pseudocode, or diff sketch, with one or two sentences of context>",
  "",
  "## Evidence",
  "",
  "- **Before:** <screenshot / output / failing test run>",
  "  **After:** <screenshot / output / passing test run>",
  "",
  "## Merge Danger",
  "",
  "**Door:** <one-way or two-way>",
  "",
  "<optional: why>",
  "",
  "**Blast Radius:** <one-word description>",
  "",
  "<optional: what could be affected by the merge>",
].join("\n");

/** Short version of the rule, for tool descriptions, which are loaded into every session. */
export const PR_DESCRIPTION_RULES = [
  "- No preamble, brief prose. Use the project's own domain terms.",
  "- Summary: the smallest visual that makes the key point (pseudocode, a call tree, a component tree, a shallow file tree, " +
    "or a `diff` sketch of one of those) in a fenced `text` or `diff` block. No Mermaid: Bitbucket Data Center does not render it.",
  "- Evidence: a before and an after. Screenshots for visual changes, placed with `{{attachment:<fileName>}}` placeholders; " +
    "otherwise test or console output, naming the test that failed before and passes now. " +
    "Never invent evidence: show only output that was really produced or screenshots the user gave. " +
    "With none, write `Not verified` and say why.",
  "- Merge Danger: Door is `two-way` when the merge is cheap to roll back, `one-way` when it is destructive or hard to reverse " +
    "(data migrations, deleted data, published API changes). Blast Radius is one word for how far a problem would reach, " +
    "optionally followed by what could break.",
].join("\n");

/** Full guidance, for the prompts that draft a description. */
export const PR_DESCRIPTION_GUIDE = [
  "Write the description with this template:",
  "",
  `${FENCE}markdown`,
  PR_DESCRIPTION_TEMPLATE,
  FENCE,
  "",
  "Skip all preambles and keep prose brief. Use the project's own domain terms (from `GLOSSARY.md` when the repository has one).",
  "",
  "### Summary",
  "",
  "Pick the smallest view that makes the key point clear, and put each visual next to the short text it supports. " +
    "Keep only the calls, files, props and states a reviewer needs. One visual is usual, two or three at most.",
  "",
  "- Logic or an algorithm: pseudocode.",
  "- Runtime control flow: a call tree.",
  "- UI structure: a component tree, with the state and module boundaries that matter.",
  "- File responsibility or a broad refactor: a shallow file tree with a short comment per entry.",
  "- A change to a shape that already exists: the same tree or pseudocode as a `diff`, so added and removed lines stand out.",
  "- A whole code block only when most of it is new, or when the reader needs the exact target shape.",
  "",
  "Use fenced `text`, `diff` or language blocks. Do not use Mermaid: Bitbucket Data Center does not render it.",
  "",
  "A call tree, as a diff:",
  "",
  `${FENCE}diff`,
  " createPullRequest",
  "   resolveBranch",
  "+  checkDescriptionShape",
  "   uploadAttachments",
  "-  save(description)",
  "+  save(applyAttachments(description))",
  FENCE,
  "",
  "A file tree, as a diff:",
  "",
  `${FENCE}diff`,
  " src/",
  " ├── tools.ts            # registers the tools",
  "+├── prDescription.ts    # template, guidance and shape check",
  " └── prompts.ts",
  FENCE,
  "",
  "Control flow, as pseudocode:",
  "",
  `${FENCE}text`,
  "on(save)",
  "  if content is unchanged",
  "    return cached result",
  "  write new content",
  "  return fresh result",
  FENCE,
  "",
  "### Evidence",
  "",
  "Concrete evidence that the change works, as a before and an after.",
  "",
  "- Screenshots are the best evidence for a visual change. Place each one with a `{{attachment:<fileName>}}` placeholder, " +
    "for example `![Login, before]({{attachment:login-before.png}})`, and pass the files in `attachments`.",
  "- Otherwise use what was really run: test results or console output. Name the exact test that failed before and passes now, " +
    "and show it as short pseudocode or trimmed output.",
  "- Use evidence that already exists: screenshots the user gave, and output from this session. " +
    "You may run the project's existing tests to capture output. Do not write new code to produce evidence.",
  "- Never invent evidence. With none, ask the user for it when you show the draft; if there is still none, " +
    "write `Not verified` and say why.",
  "",
  "### Merge Danger",
  "",
  "- **Door:** `two-way` when the merge is cheap to roll back, `one-way` when it involves destructive actions or " +
    "hard-to-reverse decisions (data migrations, deleted data, published API or contract changes). Add a line of explanation when it is not obvious.",
  "- **Blast Radius:** one word for how far a problem would reach (for example `Local`, `Module`, `Service`, `Consumers`, `Global`), " +
    "then, when useful, what could be affected: layout shift, breakage for consumers, mobile responsiveness, and so on.",
].join("\n");

const REQUIRED_PARTS: Array<{ label: string; pattern: RegExp }> = [
  { label: "## Summary", pattern: /^##[ \t]+Summary[ \t]*$/im },
  { label: "## Evidence", pattern: /^##[ \t]+Evidence[ \t]*$/im },
  { label: "## Merge Danger", pattern: /^##[ \t]+Merge Danger[ \t]*$/im },
  { label: "**Door:**", pattern: /\*\*Door:\*\*/i },
  { label: "**Blast Radius:**", pattern: /\*\*Blast Radius:\*\*/i },
];

/** The parts of the template that `description` lacks, in template order. Empty when it follows the template. */
export function missingPrDescriptionParts(description: string): string[] {
  return REQUIRED_PARTS.filter((part) => !part.pattern.test(description)).map((part) => part.label);
}

/**
 * Throws when `description` does not follow the template. The message carries the template and the rules,
 * so the caller can rewrite the description without looking anything up.
 */
export function assertPrDescriptionShape(description: string): void {
  const missing = missingPrDescriptionParts(description);
  if (missing.length === 0) return;
  throw new Error(
    [
      `The PR description does not follow the template. Missing: ${missing.join(", ")}.`,
      "Nothing was uploaded or saved. Rewrite the description with this template and call the tool again:",
      "",
      PR_DESCRIPTION_TEMPLATE,
      "",
      PR_DESCRIPTION_RULES,
      "",
      "Pass `freeform: true` only when the user explicitly asked for a different format, or to restore a previous description.",
    ].join("\n"),
  );
}
