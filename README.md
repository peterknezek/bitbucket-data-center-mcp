# bitbucket-data-center-mcp

A Model Context Protocol (MCP) server for Bitbucket Data Center, designed to improve developer productivity.

## Prerequisites

- [Node.js](https://nodejs.org/) v22.19 or higher (v24 LTS recommended)
- [pnpm](https://pnpm.io/) v9 or higher

## Environment Variables

| Variable          | Required | Description                                                                            |
| ----------------- | -------- | -------------------------------------------------------------------------------------- |
| `BITBUCKET_URL`   | Yes      | Base URL of your Bitbucket Data Center instance (e.g. `https://bitbucket.example.com`) |
| `BITBUCKET_TOKEN` | Yes      | Personal access token for authentication                                               |
| `DEBUG`           | No       | Set to any value to enable debug logging                                               |

## Installation

```bash
git clone https://github.com/peterknezek/bitbucket-data-center-mcp.git
cd bitbucket-data-center-mcp
pnpm install
```

## Available Tools

| Name                   | Description                                                                                                                                                                                                                                                                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_pr_comments`      | Fetches all unresolved inline review comments for the open PR on the current branch, including full reply threads rendered as nested trees. Pass `repoPath` (from `git rev-parse --show-toplevel`) to auto-detect project, repo, and branch via git and enable clickable file links in Cursor.                                     |
| `create_pull_request`  | Creates a pull request on Bitbucket Data Center. Auto-detects project, repo, and branch from `repoPath`. Auto-generates a PR title from branch naming convention (`<type>/<taskId>_<description>`), resolves the default target branch, validates that the branch has been pushed, and optionally adds reviewers, draft status, and screenshots (`attachments`). The description must follow the [PR description template](#pr-description-template). |
| `get_pr_review_status` | Checks whether a pull request has been reviewed and, if so, whether it was approved. The status is derived from reviewer statuses in the Bitbucket API, without LLM analysis. Pass `prId`, or `repoPath` to use the open PR for the current branch. See [PR review status](#pr-review-status).                                     |
| `get_pr_status`        | Read-only check of whether a pull request is ready to merge: state, review status per reviewer, merge conflicts, and Bitbucket's merge checks (such as required approvals or builds), with every reason it is not ready yet. Never merges or changes anything. See [PR status](#pr-status). |
| `reply_to_pr_comment`  | Posts a reply to a specific pull request comment by its ID. Use the comment IDs returned by `get_pr_comments`. Useful for acknowledging a review comment or explaining what fix was applied. Pass `repoPath` (from `git rev-parse --show-toplevel`) to auto-detect project, repo, and branch.                                      |
| `update_pull_request`  | Replaces the description (and optionally the title) of an open pull request, typically after new commits were pushed. Saves immediately; reviewers, target branch and draft status are left unchanged, and the previous description is returned. Pass `repoPath` to auto-detect project, repo, and branch. Pass `attachments` to add screenshots. The description must follow the [PR description template](#pr-description-template). |

### PR review status

`get_pr_review_status` reads the reviewers of a pull request and returns one of the following statuses:

| Status         | Meaning                                                                        | Reviewed | Approved |
| -------------- | ------------------------------------------------------------------------------ | -------- | -------- |
| `APPROVED`     | At least one reviewer approved and nobody marked the PR as **Needs work**      | yes      | yes      |
| `NEEDS_WORK`   | At least one reviewer marked the PR as **Needs work**, even if others approved | yes      | no       |
| `NOT_REVIEWED` | Reviewers are assigned, but none has approved or requested changes yet         | no       | no       |
| `NO_REVIEWERS` | No reviewers are assigned to the PR                                            | no       | no       |

Example response:

```text
PR #42: feat(CDC-123): add login flow
State: OPEN
Review status: APPROVED
Reviewed: yes
Approved: yes

Reviewed and approved — 1 of 2 reviewer(s) approved.

Reviewers:
- Jane Doe (jdoe): APPROVED
- John Smith (jsmith): UNAPPROVED
```

Merge checks configured in Bitbucket (for example, a minimum number of approvals) are not evaluated, so `APPROVED` does not guarantee the PR can be merged. When `prId` is omitted, the tool looks up the open, non-draft PR for the current branch.

### PR status

`get_pr_status` answers "is this pull request ready to merge?" without changing anything. It is marked read-only, so MCP clients that support tool annotations run it without asking for approval.

It reports the PR state, the review status (see [PR review status](#pr-review-status)) with each reviewer, merge conflicts, and Bitbucket's merge checks. The PR is ready to merge when all of the following are true:

- The PR is open and not a draft.
- The review status is `APPROVED`.
- There are no merge conflicts.
- All of Bitbucket's merge checks pass, such as required approvals, successful builds, and completed tasks.

Otherwise, every reason is listed. Example response:

```text
PR #42: feat(CDC-123): add login flow
From: feat/CDC-123_add-login-flow → main
State: OPEN
Review status: APPROVED (1 of 2 reviewer(s) approved)
Conflicts: no
Merge checks: 1 failing

Not ready to merge:
- Merge check: Not all required builds are successful yet

Reviewers:
- Jane Doe (jdoe): APPROVED
- John Smith (jsmith): UNAPPROVED
```

Merge checks are only read for open, non-draft PRs, because Bitbucket does not evaluate them otherwise. Merging itself is left to Bitbucket.

## Available Prompts

| Name                    | Description                                                                                                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `review-pr-comments`    | Fetches and displays all unresolved PR review comments as formatted, navigable links                                                                                                      |
| `create-pull-request`   | Analyzes the current branch, drafts a PR title following branch naming conventions and a description following the [PR description template](#pr-description-template), confirms with the user, then creates the pull request on Bitbucket Data Center. |
| `rebase-onto-main`      | Detects the default branch (main or master), fetches the latest changes, rebases the current branch onto it, resolves any conflicts, and force-pushes.                                    |
| `update-pr-description` | After new commits were pushed, rewrites the PR description to match the branch's current changes, following the [PR description template](#pr-description-template), confirms the draft with the user, then saves it.                                        |

## Connecting to an MCP Client

### Cursor

1. Open Cursor settings (Cmd/Ctrl + ,)
2. Navigate to **Tools & MCP** → **Installed MCP Server**
3. Add the following to your `mcp.json`:

```json
{
  "mcpServers": {
    "bitbucket-data-center-mcp": {
      "command": "npm",
      "args": [
        "--silent",
        "--prefix",
        "/path/to/bitbucket-data-center-mcp",
        "run",
        "dev"
      ],
      "env": {
        "BITBUCKET_URL": "https://bitbucket.example.com",
        "BITBUCKET_TOKEN": "your-personal-access-token"
      }
    }
  }
}
```

**Note:** Replace `/path/to/bitbucket-data-center-mcp` with the actual path to this repository on your system.

### Claude Desktop

1. Open your Claude Desktop config file:
   - macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
   - Windows: `%APPDATA%\Claude\claude_desktop_config.json`
2. Add the following to the `mcpServers` section:

```json
{
  "mcpServers": {
    "bitbucket-data-center-mcp": {
      "command": "npm",
      "args": [
        "--silent",
        "--prefix",
        "/path/to/bitbucket-data-center-mcp",
        "run",
        "dev"
      ],
      "env": {
        "BITBUCKET_URL": "https://bitbucket.example.com",
        "BITBUCKET_TOKEN": "your-personal-access-token"
      }
    }
  }
}
```

**Note:** Replace `/path/to/bitbucket-data-center-mcp` with the actual path to this repository on your system.

## For Developers

### Scripts

| Command          | Description             |
| ---------------- | ----------------------- |
| `pnpm dev`       | Run the MCP server      |
| `pnpm test`      | Run tests               |
| `pnpm typecheck` | Type-check the project  |
| `pnpm inspect`   | Launch MCP Inspector UI |

### Debugging with MCP Inspector

The project includes [`@modelcontextprotocol/inspector`](https://github.com/modelcontextprotocol/inspector) (v2) as a dev dependency. Use it to interactively test tools, resources, and prompts exposed by the server.

**Start the inspector with the server preconfigured:**

```bash
pnpm exec mcp-inspector -e BITBUCKET_URL=https://bitbucket.example.com -e BITBUCKET_TOKEN=your-personal-access-token tsx src/index.ts
```

The terminal prints a URL like `http://127.0.0.1:6274?MCP_INSPECTOR_API_TOKEN=…`. Open that exact URL (it includes the session auth token), then toggle the `tsx` server card to **Connected**. The inspector spawns the server process and proxies the MCP protocol.

**Environment variables:** The spawned server does not inherit your shell environment. Pass `BITBUCKET_URL` and `BITBUCKET_TOKEN` with `-e KEY=VALUE` as shown above.

`pnpm inspect` starts the inspector with an empty server list. You can add the server there via **Add Servers → Add manually**.

**Scripted checks with the inspector CLI:**

```bash
pnpm exec mcp-inspector --cli tsx src/index.ts -e BITBUCKET_URL=https://bitbucket.example.com -e BITBUCKET_TOKEN=your-personal-access-token --method tools/list
```

Mode flags (`--web`, `--cli`, `--tui`) must come first. In `--cli` mode, put the server command before the options.

## PR description template

`create_pull_request` and `update_pull_request` expect the description in three sections:

````markdown
## Summary

<tree, pseudocode, or diff sketch, with one or two sentences of context>

## Evidence

- **Before:** <screenshot / output / failing test run>
  **After:** <screenshot / output / passing test run>

## Merge Danger

**Door:** <one-way or two-way>

<optional: why>

**Blast Radius:** <one-word description>

<optional: what could be affected by the merge>
````

- **Summary** shows the change with the smallest visual that makes the point: pseudocode, a call tree, a component tree, a shallow file tree, or a `diff` sketch of one of those. Mermaid is left out because Bitbucket Data Center does not render it.
- **Evidence** is a before and an after: screenshots for visual changes (see [Screenshots in PR descriptions](#screenshots-in-pr-descriptions)), otherwise test or console output. When nothing was verified, it says `Not verified`.
- **Merge Danger** says whether the merge is cheap to roll back (a two-way door) or hard to reverse (a one-way door), and how far a problem would reach.

A description that lacks one of the three headings, `**Door:**` or `**Blast Radius:**` is rejected before anything is uploaded or saved, and the error returns the template. Pass `freeform: true` to skip the check, for example to restore a description written before the template. A pull request created without a description is not checked.

The template, the guidance and the check live in [`src/prDescription.ts`](src/prDescription.ts). The template comes from the [`show-me` skill](https://github.com/humanlayer/skills/blob/main/plugins/show-me/skills/show-me/SKILL.md) by Dex Horthy (HumanLayer), via Matt Pocock's `pr` skill.

## Screenshots in PR descriptions

`create_pull_request` and `update_pull_request` accept `attachments`: absolute paths to local images (png, jpg, gif, webp, svg). Each image is uploaded to the repository once and referenced as `attachment:<repoId>/<attachmentId>`, the same reference the Bitbucket web UI writes when an image is pasted.

To choose where an image appears, put `{{attachment:<fileName>}}` in the description, where `<fileName>` is the image's base name with extension (exact, case-sensitive match). The placeholder is replaced with the bare reference, so write the image Markdown around it. For example, a Before/After table:

```markdown
| Before | After |
| ------ | ----- |
| ![Calculator, mobile, before]({{attachment:calculator-mobile-before.png}}) | ![Calculator, mobile, after]({{attachment:calculator-mobile-after.png}}) |
```

- A placeholder can be used more than once; every occurrence is replaced and the file is uploaded once.
- Images that no placeholder refers to are appended under a `### Screenshots` heading as `![file.png](attachment:<repoId>/<attachmentId>)`. If every image is placed, no such section is added.
- `attachment:<repoId>/<attachmentId>` references already in the description are left as they are. The tool result lists each uploaded file as `fileName -> attachment:<repoId>/<attachmentId>`, so later edits can reuse the reference without uploading again.
- Before anything is uploaded or saved, the request fails if a placeholder has no matching file, if two attachments share a base name, or if a file is missing, not an absolute path, or not a supported image.

Bitbucket Data Center has no documented REST endpoint for uploading attachments, so this uses the web UI's own endpoint (`POST /projects/{key}/repos/{slug}/attachments`, multipart field `file`). It has been tested against a real Bitbucket Data Center instance, but Atlassian may change it in a future version. Deleting an uploaded attachment needs repository admin rights.
