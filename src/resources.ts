import { type BitbucketClient } from "./client.js";

interface PullRequest {
  id: number;
  fromRef: { displayId: string };
  draft?: boolean;
}

export async function findOpenPrForBranch(
  client: BitbucketClient,
  project: string,
  repo: string,
  branch: string,
): Promise<number> {
  const prs = await client.paginate<PullRequest>(`/rest/api/1.0/projects/${project}/repos/${repo}/pull-requests`, {
    state: "OPEN",
  });

  const pr = prs.find((p) => !p.draft && p.fromRef.displayId === branch);

  if (!pr) {
    throw new Error(`No open pull request found for branch "${branch}" in ${project}/${repo}`);
  }

  return pr.id;
}

export interface ReplyResult {
  id: number;
  text: string;
  replies: ReplyResult[];
}

export interface CommentResult {
  id: number;
  file: string;
  line: number | null;
  lineType: string | null;
  severity: string;
  text: string;
  replies: ReplyResult[];
}

interface Comment {
  id: number;
  text: string;
  severity?: string;
  threadResolved?: boolean;
  anchor?: {
    path?: string;
    line?: number;
    lineType?: string;
  };
  comments?: Comment[];
}

interface Activity {
  action: string;
  comment?: Comment;
}

interface BranchRef {
  displayId: string;
}

export async function getDefaultBranch(client: BitbucketClient, project: string, repo: string): Promise<string> {
  const branch = await client.get<BranchRef>(`/rest/api/1.0/projects/${project}/repos/${repo}/branches/default`);
  return branch.displayId;
}

interface CreatePrPayload {
  title: string;
  description?: string;
  state: "OPEN";
  draft: boolean;
  fromRef: { id: string; repository: { slug: string; project: { key: string } } };
  toRef: { id: string; repository: { slug: string; project: { key: string } } };
  reviewers: Array<{ user: { name: string } }>;
}

export interface CreatedPr {
  id: number;
  links: { self: Array<{ href: string }> };
}

export async function createPr(
  client: BitbucketClient,
  project: string,
  repo: string,
  options: {
    title: string;
    description?: string;
    fromBranch: string;
    toBranch: string;
    reviewers?: string[];
    draft?: boolean;
  },
): Promise<CreatedPr> {
  const refRepo = { slug: repo, project: { key: project } };
  const payload: CreatePrPayload = {
    title: options.title,
    description: options.description,
    state: "OPEN",
    draft: options.draft ?? false,
    fromRef: { id: `refs/heads/${options.fromBranch}`, repository: refRepo },
    toRef: { id: `refs/heads/${options.toBranch}`, repository: refRepo },
    reviewers: (options.reviewers ?? []).map((name) => ({ user: { name } })),
  };
  return client.post<CreatedPr>(`/rest/api/1.0/projects/${project}/repos/${repo}/pull-requests`, payload);
}

export interface CommentReply {
  id: number;
  text: string;
}

export async function replyToPrComment(
  client: BitbucketClient,
  project: string,
  repo: string,
  prId: number,
  commentId: number,
  text: string,
): Promise<CommentReply> {
  return client.post<CommentReply>(`/rest/api/1.0/projects/${project}/repos/${repo}/pull-requests/${prId}/comments`, {
    text,
    parent: { id: commentId },
  });
}

function mapReplies(comments: Comment[] | undefined): ReplyResult[] {
  if (!comments?.length) return [];
  return comments.map((c) => ({ id: c.id, text: c.text, replies: mapReplies(c.comments) }));
}

export async function getPrComments(
  client: BitbucketClient,
  project: string,
  repo: string,
  prId: number,
): Promise<CommentResult[]> {
  const activities = await client.paginate<Activity>(
    `/rest/api/1.0/projects/${project}/repos/${repo}/pull-requests/${prId}/activities`,
  );

  const commented = activities.filter((a) => a.action === "COMMENTED" && a.comment != null);
  const withAnchor = commented.filter((a) => a.comment!.anchor?.path != null);
  const unresolved = withAnchor.filter((a) => !a.comment!.threadResolved);

  if (process.env.DEBUG) {
    console.error(
      `[getPrComments] total activities=${activities.length} commented=${commented.length} withAnchor=${withAnchor.length} unresolved=${unresolved.length}`,
    );
  }

  return unresolved.map((a) => {
    const c = a.comment!;
    return {
      id: c.id,
      file: c.anchor!.path!,
      line: c.anchor!.line ?? null,
      lineType: c.anchor!.lineType ?? null,
      severity: c.severity ?? "NORMAL",
      text: c.text,
      replies: mapReplies(c.comments),
    };
  });
}

export type ReviewerStatus = "APPROVED" | "NEEDS_WORK" | "UNAPPROVED";

interface PullRequestParticipant {
  user: { name: string; displayName?: string };
  role: "AUTHOR" | "REVIEWER" | "PARTICIPANT";
  approved: boolean;
  status: ReviewerStatus;
}

interface PullRequestRef {
  id: string;
  displayId: string;
  repository: { slug: string; project: { key: string } };
}

export interface PullRequestDetails {
  id: number;
  title: string;
  state: "OPEN" | "MERGED" | "DECLINED";
  draft?: boolean;
  fromRef: PullRequestRef;
  toRef: PullRequestRef;
  reviewers: PullRequestParticipant[];
  links?: { self?: Array<{ href: string }> };
}

export interface ReviewerResult {
  name: string;
  displayName: string;
  status: ReviewerStatus;
}

export type OverallReviewStatus = "NO_REVIEWERS" | "NOT_REVIEWED" | "NEEDS_WORK" | "APPROVED";

export interface ReviewStatusResult {
  prId: number;
  title: string;
  state: string;
  draft: boolean;
  url: string | null;
  status: OverallReviewStatus;
  reviewed: boolean;
  approved: boolean;
  approvals: number;
  reviewers: ReviewerResult[];
}

export function summarizeReviewStatus(reviewers: ReviewerResult[]): {
  status: OverallReviewStatus;
  reviewed: boolean;
  approved: boolean;
  approvals: number;
} {
  const approvals = reviewers.filter((r) => r.status === "APPROVED").length;
  const needsWork = reviewers.some((r) => r.status === "NEEDS_WORK");

  if (reviewers.length === 0) {
    return { status: "NO_REVIEWERS", reviewed: false, approved: false, approvals };
  }
  if (needsWork) {
    return { status: "NEEDS_WORK", reviewed: true, approved: false, approvals };
  }
  if (approvals > 0) {
    return { status: "APPROVED", reviewed: true, approved: true, approvals };
  }
  return { status: "NOT_REVIEWED", reviewed: false, approved: false, approvals };
}

export async function getPr(
  client: BitbucketClient,
  project: string,
  repo: string,
  prId: number,
): Promise<PullRequestDetails> {
  return client.get<PullRequestDetails>(`/rest/api/1.0/projects/${project}/repos/${repo}/pull-requests/${prId}`);
}

export function reviewStatusFromPr(pr: PullRequestDetails): ReviewStatusResult {
  const reviewers = (pr.reviewers ?? []).map((r) => ({
    name: r.user.name,
    displayName: r.user.displayName ?? r.user.name,
    status: r.status,
  }));

  return {
    prId: pr.id,
    title: pr.title,
    state: pr.state,
    draft: pr.draft ?? false,
    url: pr.links?.self?.[0]?.href ?? null,
    reviewers,
    ...summarizeReviewStatus(reviewers),
  };
}

export async function getPrReviewStatus(
  client: BitbucketClient,
  project: string,
  repo: string,
  prId: number,
): Promise<ReviewStatusResult> {
  return reviewStatusFromPr(await getPr(client, project, repo, prId));
}

interface MergeabilityResponse {
  canMerge?: boolean;
  conflicted: boolean;
  outcome?: "CLEAN" | "CONFLICTED" | "UNKNOWN";
  vetoes?: Array<{ summaryMessage: string; detailedMessage?: string }>;
}

export interface Mergeability {
  canMerge: boolean;
  conflicted: boolean;
  /** True while Bitbucket is still computing whether the PR can be merged. */
  pending: boolean;
  vetoes: string[];
}

/** Reads Bitbucket's merge checks for a PR (GET only; this never merges). */
export async function getMergeability(
  client: BitbucketClient,
  project: string,
  repo: string,
  prId: number,
): Promise<Mergeability> {
  const res = await client.get<MergeabilityResponse>(
    `/rest/api/1.0/projects/${project}/repos/${repo}/pull-requests/${prId}/merge`,
  );
  const vetoes = (res.vetoes ?? []).map((v) =>
    v.detailedMessage && v.detailedMessage !== v.summaryMessage
      ? `${v.summaryMessage}: ${v.detailedMessage}`
      : v.summaryMessage,
  );
  return {
    canMerge: res.canMerge ?? (!res.conflicted && vetoes.length === 0),
    conflicted: res.conflicted,
    pending: res.outcome === "UNKNOWN",
    vetoes,
  };
}

/**
 * Reasons the PR is not ready to merge: not open, a draft, not approved, merge conflicts,
 * or failing Bitbucket merge checks. An empty list means it is ready.
 * `mergeability` is null when merge checks were not read (closed or draft PRs).
 */
export function getMergeBlockers(
  pr: PullRequestDetails,
  review: ReviewStatusResult,
  mergeability: Mergeability | null,
): string[] {
  const blockers: string[] = [];
  if (pr.state !== "OPEN") blockers.push(`Pull request is ${pr.state}, not OPEN.`);
  if (pr.draft) blockers.push("Pull request is a draft.");
  if (review.status !== "APPROVED") blockers.push(`Review status is ${review.status}, not APPROVED.`);
  if (mergeability) {
    if (mergeability.conflicted) blockers.push("Pull request has merge conflicts.");
    for (const veto of mergeability.vetoes) blockers.push(`Merge check: ${veto}`);
    if (!mergeability.canMerge && !mergeability.conflicted && mergeability.vetoes.length === 0) {
      blockers.push(
        mergeability.pending
          ? "Bitbucket is still checking whether the pull request can be merged. Check again in a moment."
          : "Bitbucket reports that the pull request cannot be merged.",
      );
    }
  }
  return blockers;
}
