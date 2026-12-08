import type { GithubLanguage, GithubRepo, GithubStats } from "./types";
import { clip } from "./text";

// Pulls a candidate's public GitHub footprint with the REST API (plus GraphQL
// for the contribution calendar when GITHUB_TOKEN is set) and turns it into
// plain numbers. Interpretation (skills, seniority) happens in analyzeGithub.

const API = "https://api.github.com";
const cache = new Map<string, { at: number; stats: GithubStats }>();
const CACHE_MS = 30 * 60 * 1000;

export class GithubError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

// If GITHUB_TOKEN is invalid, fall back to unauthenticated calls instead of failing.
let tokenRejected = false;
const useToken = () => Boolean(process.env.GITHUB_TOKEN) && !tokenRejected;

function headers(accept = "application/vnd.github+json"): HeadersInit {
  const h: Record<string, string> = {
    Accept: accept,
    "User-Agent": "career-agent-demo",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (useToken()) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

async function gh<T>(path: string): Promise<T> {
  let res = await fetch(`${API}${path}`, { headers: headers(), signal: AbortSignal.timeout(10000) });
  if (res.status === 401 && useToken()) {
    tokenRejected = true;
    console.warn("GITHUB_TOKEN was rejected; continuing without it.");
    res = await fetch(`${API}${path}`, { headers: headers(), signal: AbortSignal.timeout(10000) });
  }
  if (res.status === 404) throw new GithubError("GitHub user or resource not found.", 404);
  if (res.status === 403 || res.status === 429) {
    const reset = res.headers.get("x-ratelimit-reset");
    const when = reset ? new Date(Number(reset) * 1000).toLocaleTimeString() : "later";
    throw new GithubError(
      `GitHub rate limit reached. Try again after ${when}, or set GITHUB_TOKEN for a higher limit.`,
      429,
    );
  }
  if (!res.ok) throw new GithubError(`GitHub API returned ${res.status} for ${path}`, res.status);
  return (await res.json()) as T;
}

async function ghRaw(path: string): Promise<string | null> {
  try {
    const res = await fetch(`${API}${path}`, {
      headers: headers("application/vnd.github.raw"),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

interface ApiUser {
  login: string;
  name: string | null;
  avatar_url: string;
  bio: string | null;
  company: string | null;
  location: string | null;
  blog: string | null;
  followers: number;
  following: number;
  public_repos: number;
  created_at: string;
  hireable: boolean | null;
  html_url: string;
  type: string;
}

interface ApiRepo {
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  stargazers_count: number;
  forks_count: number;
  language: string | null;
  topics?: string[];
  pushed_at: string;
  created_at: string;
  fork: boolean;
  homepage: string | null;
  size: number;
  archived: boolean;
}

interface ApiEvent {
  type: string;
  created_at: string;
  repo: { name: string };
  payload: { size?: number; commits?: unknown[]; action?: string };
}

export function normalizeUsername(input: string): string {
  const trimmed = input.trim().replace(/^@/, "");
  const fromUrl = trimmed.match(/github\.com\/([A-Za-z0-9-]+)/i);
  const login = fromUrl ? fromUrl[1] : trimmed;
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(login)) {
    throw new GithubError("That doesn't look like a GitHub username.", 400);
  }
  return login;
}

export async function fetchGithubStats(rawUsername: string): Promise<GithubStats> {
  const login = normalizeUsername(rawUsername);
  const key = login.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.stats;

  const warnings: string[] = [];
  const user = await gh<ApiUser>(`/users/${login}`);
  const allRepos = await gh<ApiRepo[]>(`/users/${login}/repos?per_page=100&sort=pushed&type=owner`);

  const originals = allRepos.filter((r) => !r.fork && !r.archived);
  const forks = allRepos.filter((r) => r.fork);
  const ranked = originals
    .map((r) => ({ r, score: repoScore(r) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.r);

  // Per-repo language bytes for the top repos (one call each), READMEs for the top 3.
  const top = ranked.slice(0, 10);
  const languagesPerRepo = await Promise.all(
    top.map((r) => gh<Record<string, number>>(`/repos/${r.full_name}/languages`).catch(() => ({}))),
  );
  const readmes = await Promise.all(top.slice(0, 3).map((r) => ghRaw(`/repos/${r.full_name}/readme`)));

  const repos: GithubRepo[] = ranked.slice(0, 30).map((r, i) => ({
    name: r.name,
    description: r.description,
    url: r.html_url,
    stars: r.stargazers_count,
    forks: r.forks_count,
    language: r.language,
    topics: r.topics ?? [],
    pushedAt: r.pushed_at,
    createdAt: r.created_at,
    isFork: r.fork,
    homepage: r.homepage || null,
    sizeKb: r.size,
    languages: i < top.length ? languagesPerRepo[i] : r.language ? { [r.language]: r.size * 1024 } : {},
    readme: i < 3 && readmes[i] ? clip(cleanReadme(readmes[i]!), 1500) : null,
  }));

  const languages = aggregateLanguages(repos, originals);
  const topics = countTopics(originals);

  // Public events: GitHub keeps the last 90 days, at most 300 events.
  const events: ApiEvent[] = [];
  for (let page = 1; page <= 3; page++) {
    try {
      const batch = await gh<ApiEvent[]>(`/users/${login}/events/public?per_page=100&page=${page}`);
      events.push(...batch);
      if (batch.length < 100) break;
    } catch (e) {
      warnings.push(`Could not read all recent activity: ${(e as Error).message}`);
      break;
    }
  }
  const activity = summarizeEvents(events, login);

  let pullRequests: GithubStats["pullRequests"] = null;
  try {
    const [all, merged] = await Promise.all([
      gh<{ total_count: number }>(`/search/issues?q=${encodeURIComponent(`author:${login} type:pr`)}&per_page=1`),
      gh<{ total_count: number }>(
        `/search/issues?q=${encodeURIComponent(`author:${login} type:pr is:merged`)}&per_page=1`,
      ),
    ]);
    pullRequests = { total: all.total_count, merged: merged.total_count };
  } catch {
    warnings.push("Pull request totals were skipped (GitHub search rate limit).");
  }

  let contributions: GithubStats["contributions"] = null;
  if (useToken()) {
    contributions = await fetchContributionCalendar(login).catch(() => {
      warnings.push("Contribution calendar unavailable.");
      return null;
    });
  } else {
    warnings.push("Set GITHUB_TOKEN to include the yearly contribution calendar.");
  }

  const totals = {
    stars: originals.reduce((s, r) => s + r.stargazers_count, 0),
    forks: originals.reduce((s, r) => s + r.forks_count, 0),
    originalRepos: originals.length,
    forkedRepos: forks.length,
  };

  const stats: GithubStats = {
    user: {
      login: user.login,
      name: user.name,
      avatarUrl: user.avatar_url,
      bio: user.bio,
      company: user.company,
      location: user.location,
      blog: user.blog || null,
      followers: user.followers,
      following: user.following,
      publicRepos: user.public_repos,
      createdAt: user.created_at,
      hireable: user.hireable,
      htmlUrl: user.html_url,
    },
    accountAgeYears: Math.round(((Date.now() - new Date(user.created_at).getTime()) / 31_557_600_000) * 10) / 10,
    languages,
    repos,
    totals,
    topics,
    activity,
    pullRequests,
    contributions,
    fetchedAt: new Date().toISOString(),
    warnings,
  };
  cache.set(key, { at: Date.now(), stats });
  return stats;
}

function repoScore(r: ApiRepo): number {
  const ageDays = (Date.now() - new Date(r.pushed_at).getTime()) / 86_400_000;
  const recency = Math.max(0, 1 - ageDays / 730); // fades over two years
  return (
    Math.log2(1 + r.stargazers_count) * 4 +
    Math.log2(1 + r.forks_count) * 3 +
    recency * 4 +
    Math.log2(1 + r.size) * 0.5 +
    (r.description ? 1 : 0) +
    (r.topics?.length ? 1 : 0)
  );
}

function aggregateLanguages(repos: GithubRepo[], originals: ApiRepo[]): GithubLanguage[] {
  const bytes = new Map<string, number>();
  const repoCount = new Map<string, number>();
  for (const repo of repos) {
    for (const [lang, b] of Object.entries(repo.languages)) {
      bytes.set(lang, (bytes.get(lang) ?? 0) + b);
    }
  }
  for (const r of originals) {
    if (r.language) repoCount.set(r.language, (repoCount.get(r.language) ?? 0) + 1);
  }
  const total = Array.from(bytes.values()).reduce((a, b) => a + b, 0) || 1;
  return Array.from(bytes.entries())
    .map(([name, b]) => ({ name, bytes: b, share: b / total, repos: repoCount.get(name) ?? 0 }))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 12);
}

function countTopics(repos: ApiRepo[]) {
  const counts = new Map<string, number>();
  for (const r of repos) for (const t of r.topics ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15);
}

function summarizeEvents(events: ApiEvent[], login: string): GithubStats["activity"] {
  const days = new Set<string>();
  const weekday = [0, 0, 0, 0, 0, 0, 0];
  const external = new Set<string>();
  let pushes = 0,
    commits = 0,
    prs = 0,
    reviews = 0,
    issues = 0;
  for (const e of events) {
    const d = new Date(e.created_at);
    days.add(e.created_at.slice(0, 10));
    weekday[d.getUTCDay()]++;
    const owner = e.repo.name.split("/")[0];
    if (owner.toLowerCase() !== login.toLowerCase()) external.add(e.repo.name);
    switch (e.type) {
      case "PushEvent":
        pushes++;
        commits += e.payload.size ?? e.payload.commits?.length ?? 1;
        break;
      case "PullRequestEvent":
        if (e.payload.action === "opened") prs++;
        break;
      case "PullRequestReviewEvent":
      case "PullRequestReviewCommentEvent":
        reviews++;
        break;
      case "IssuesEvent":
      case "IssueCommentEvent":
        issues++;
        break;
    }
  }
  return {
    eventsAnalyzed: events.length,
    pushes,
    commits,
    pullRequestsOpened: prs,
    reviews,
    issues,
    activeDays: days.size,
    lastActive: events[0]?.created_at ?? null,
    externalRepos: Array.from(external).slice(0, 12),
    weekdayHistogram: weekday,
  };
}

async function fetchContributionCalendar(login: string) {
  const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{contributionCount}}}}}}`;
  const res = await fetch(`${API}/graphql`, {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { login } }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`GraphQL ${res.status}`);
  const body = (await res.json()) as {
    data?: {
      user?: {
        contributionsCollection: {
          contributionCalendar: {
            totalContributions: number;
            weeks: { contributionDays: { contributionCount: number }[] }[];
          };
        };
      };
    };
  };
  const cal = body.data?.user?.contributionsCollection.contributionCalendar;
  if (!cal) throw new Error("no calendar");
  return {
    totalLastYear: cal.totalContributions,
    weeks: cal.weeks.map((w) => w.contributionDays.reduce((s, d) => s + d.contributionCount, 0)),
  };
}

function cleanReadme(md: string): string {
  return md
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`|-]{2,}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A compact text digest of the stats, for prompts. */
export function statsDigest(s: GithubStats): string {
  const langs = s.languages
    .slice(0, 8)
    .map((l) => `${l.name} ${(l.share * 100).toFixed(0)}% (${l.repos} repos)`)
    .join(", ");
  const repos = s.repos
    .slice(0, 10)
    .map(
      (r) =>
        `- ${r.name} [${Object.keys(r.languages).slice(0, 4).join("/") || r.language || "?"}] ★${r.stars} forks ${r.forks}, last push ${r.pushedAt.slice(0, 10)}${r.topics.length ? `, topics: ${r.topics.slice(0, 6).join(", ")}` : ""}${r.description ? `: ${r.description}` : ""}${r.readme ? `\n  README: ${clip(r.readme, 600)}` : ""}`,
    )
    .join("\n");
  const a = s.activity;
  return [
    `GitHub user ${s.user.login}${s.user.name ? ` (${s.user.name})` : ""}; account ${s.accountAgeYears} years old; ${s.user.followers} followers.`,
    s.user.bio ? `Bio: ${s.user.bio}` : "",
    s.user.company ? `Company: ${s.user.company}` : "",
    s.user.location ? `Location: ${s.user.location}` : "",
    `Original repos: ${s.totals.originalRepos}, forks: ${s.totals.forkedRepos}, total stars: ${s.totals.stars}.`,
    `Languages by code volume (top repos): ${langs || "none"}.`,
    s.topics.length ? `Topics: ${s.topics.map((t) => t.name).join(", ")}.` : "",
    `Last 90 days: ${a.commits} commits in ${a.pushes} pushes, ${a.pullRequestsOpened} PRs opened, ${a.reviews} reviews, ${a.issues} issue interactions, active on ${a.activeDays} days. Last active ${a.lastActive?.slice(0, 10) ?? "unknown"}.`,
    a.externalRepos.length ? `Contributed to others' repos: ${a.externalRepos.join(", ")}.` : "",
    s.pullRequests ? `All-time PRs: ${s.pullRequests.total} opened, ${s.pullRequests.merged} merged.` : "",
    s.contributions ? `Contributions in the last year: ${s.contributions.totalLastYear}.` : "",
    `Top repositories:\n${repos || "(none)"}`,
  ]
    .filter(Boolean)
    .join("\n");
}
