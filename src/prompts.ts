import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { PR_DESCRIPTION_GUIDE } from "./prDescription.js";

export function registerPrompts(server: McpServer) {
  server.registerPrompt(
    "review-pr-comments",
    {
      title: "Review PR Comments",
      description: "Fetches and displays all unresolved PR review comments as formatted, navigable links.",
    },
    async () => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `You are helping a developer review pull request comments. Display the comments only — do not implement any fixes.

Follow these steps exactly:

1. Run \`git rev-parse --show-toplevel\` to get the absolute path of the repository root.
2. Call the \`get_pr_comments\` tool with \`repoPath\` set to that path.
3. Present the formatted comments to the developer exactly as returned by the tool.
4. Stop here. Do NOT implement any changes, do NOT edit any files, do NOT suggest fixes unless the developer explicitly asks.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "rebase-onto-main",
    {
      title: "Rebase onto Main",
      description:
        "Detects the default branch (main or master), fetches the latest changes, rebases the current branch onto it, resolves any conflicts, and force-pushes.",
    },
    async () => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: "Detect whether the default branch in this repo is called `main` or `master`, then rebase the current branch onto it, resolve any conflicts, and force-push.",
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "create-pull-request",
    {
      title: "Create Pull Request",
      description:
        "Analyzes the current branch, drafts a PR title and a Summary / Evidence / Merge Danger description, confirms with the user, then creates the pull request on Bitbucket Data Center.",
    },
    async () => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `You are helping a developer create a pull request. Your ONLY job is to summarize the changes, draft a title, and call the create_pull_request tool. Do NOT modify any files, do NOT implement any changes, do NOT suggest code fixes — not even if you notice issues in the diff.

Follow these steps exactly:

1. Run \`git rev-parse --show-toplevel\` to get the repo path.
2. Run \`git branch --show-current\` to get the current branch name.
3. Extract the type and task ID from the branch using the pattern \`(fix|feat|refactor|chore)/([A-Z]+-\\d+)_\`.
   - Example: \`feat/CDC-123_add-login-flow\` → type=feat, taskId=CDC-123
   - If the branch does not match, ask the user: "What is the Jira task ID for this work? (e.g. CDC-123)" and wait for their answer before continuing.
4. Run \`git log origin/HEAD..HEAD --oneline\` to see the commits on this branch.
5. Run \`git diff origin/HEAD..HEAD --stat\` to see which files changed, then \`git diff origin/HEAD..HEAD\` to read the changes themselves. For a very large diff, read the files that matter most.
6. Draft:
   - **Title**: \`<type>(<taskId>): <brief description>\` — imperative mood, lowercase, no period
   - **Description**: follow the "PR description" guidance below.
7. Show the draft to the user and ask: "Does this look good? Any changes, reviewers or screenshots to add?"
8. Once confirmed, call \`create_pull_request\` with \`repoPath\`, \`title\`, \`description\`, \`reviewers\` (if any were specified), and \`attachments\` (absolute paths of any screenshots the user gave).
9. Stop. Do NOT do anything else after the pull request is created.

## PR description

${PR_DESCRIPTION_GUIDE}`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "update-pr-description",
    {
      title: "Update PR Description",
      description:
        "After new commits were pushed to the PR's branch, rewrites the PR description to match the branch's current changes, confirms with the user, then saves it on Bitbucket Data Center.",
    },
    async () => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `You are helping a developer update the description of their pull request after they pushed new commits to it. Your ONLY job is to draft the new description and call the update_pull_request tool. Do NOT modify any files, do NOT implement any changes, do NOT suggest code fixes.

Follow these steps exactly:

1. Run \`git rev-parse --show-toplevel\` to get the repo path.
2. Run \`git status -sb\` to check the branch is pushed. If it is ahead of its upstream, show the user \`git push\` and ask for confirmation before running it. Do NOT push without confirmation.
3. Run \`git log origin/HEAD..HEAD --oneline\`, \`git diff origin/HEAD..HEAD --stat\` and \`git diff origin/HEAD..HEAD\` to see everything the branch changes, including the new commits. For a very large diff, read the files that matter most.
4. Draft the description for the whole branch as it is now, following the "PR description" guidance below. Keep any existing \`![...](attachment:<repoId>/<attachmentId>)\` images unchanged so they stay visible, moving them into the Evidence section where they fit.
5. Show the draft to the user and ask: "Update the PR description to this?"
6. Once confirmed, call \`update_pull_request\` with \`repoPath\`, \`description\`, and \`attachments\` (absolute paths of any new screenshots the user gave).
7. Stop. Do NOT do anything else after the description is updated.

## PR description

${PR_DESCRIPTION_GUIDE}`,
          },
        },
      ],
    }),
  );
}
