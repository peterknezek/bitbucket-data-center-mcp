import { describe, expect, it } from "vitest";
import {
  getMergeBlockers,
  reviewStatusFromPr,
  summarizeReviewStatus,
  type Mergeability,
  type PullRequestDetails,
  type ReviewerResult,
} from "./resources.js";

const reviewer = (status: ReviewerResult["status"]): ReviewerResult => ({ name: "u", displayName: "U", status });

describe("summarizeReviewStatus", () => {
  it("reports NO_REVIEWERS when nobody is assigned", () => {
    expect(summarizeReviewStatus([])).toEqual({
      status: "NO_REVIEWERS",
      reviewed: false,
      approved: false,
      approvals: 0,
    });
  });

  it("reports NOT_REVIEWED when no reviewer has acted", () => {
    expect(summarizeReviewStatus([reviewer("UNAPPROVED"), reviewer("UNAPPROVED")])).toMatchObject({
      status: "NOT_REVIEWED",
      reviewed: false,
      approved: false,
    });
  });

  it("reports APPROVED when at least one reviewer approved and none requested changes", () => {
    expect(summarizeReviewStatus([reviewer("APPROVED"), reviewer("UNAPPROVED")])).toEqual({
      status: "APPROVED",
      reviewed: true,
      approved: true,
      approvals: 1,
    });
  });

  it("reports NEEDS_WORK when any reviewer requested changes, even with approvals", () => {
    expect(summarizeReviewStatus([reviewer("APPROVED"), reviewer("NEEDS_WORK")])).toEqual({
      status: "NEEDS_WORK",
      reviewed: true,
      approved: false,
      approvals: 1,
    });
  });
});

describe("getMergeBlockers", () => {
  const ref = (name: string) => ({
    id: `refs/heads/${name}`,
    displayId: name,
    repository: { slug: "repo", project: { key: "PROJ" } },
  });
  const pr = (overrides: Partial<PullRequestDetails> = {}): PullRequestDetails => ({
    id: 1,
    title: "feat(CDC-1): add login",
    state: "OPEN",
    draft: false,
    fromRef: ref("feat/CDC-1_add-login"),
    toRef: ref("main"),
    reviewers: [{ user: { name: "jdoe" }, role: "REVIEWER", approved: true, status: "APPROVED" }],
    ...overrides,
  });
  const clean: Mergeability = { canMerge: true, conflicted: false, pending: false, vetoes: [] };
  const blockers = (p: PullRequestDetails, m: Mergeability | null = clean) => getMergeBlockers(p, reviewStatusFromPr(p), m);

  it("reports an open, approved PR that passes all checks as ready", () => {
    expect(blockers(pr())).toEqual([]);
  });

  it("blocks when the PR is not approved", () => {
    const p = pr({ reviewers: [{ user: { name: "jdoe" }, role: "REVIEWER", approved: false, status: "NEEDS_WORK" }] });
    expect(blockers(p)).toEqual(["Review status is NEEDS_WORK, not APPROVED."]);
    expect(blockers(pr({ reviewers: [] }))).toEqual(["Review status is NO_REVIEWERS, not APPROVED."]);
  });

  it("blocks drafts and closed PRs without merge checks", () => {
    expect(blockers(pr({ draft: true }), null)).toEqual(["Pull request is a draft."]);
    expect(blockers(pr({ state: "MERGED" }), null)).toEqual(["Pull request is MERGED, not OPEN."]);
    expect(blockers(pr({ state: "DECLINED" }), null)).toEqual(["Pull request is DECLINED, not OPEN."]);
  });

  it("reports Bitbucket merge checks and conflicts", () => {
    expect(
      blockers(pr(), { canMerge: false, conflicted: true, pending: false, vetoes: ["Requires 2 approvals"] }),
    ).toEqual(["Pull request has merge conflicts.", "Merge check: Requires 2 approvals"]);
  });

  it("blocks when Bitbucket says no without giving a reason", () => {
    expect(blockers(pr(), { canMerge: false, conflicted: false, pending: false, vetoes: [] })).toEqual([
      "Bitbucket reports that the pull request cannot be merged.",
    ]);
  });

  it("says to check again while Bitbucket is still computing", () => {
    expect(blockers(pr(), { canMerge: false, conflicted: false, pending: true, vetoes: [] })).toEqual([
      "Bitbucket is still checking whether the pull request can be merged. Check again in a moment.",
    ]);
  });
});
