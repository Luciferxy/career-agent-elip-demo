// Shared types for the career-agent demo.

export type RemotePref = "remote" | "hybrid" | "onsite" | "any";

export interface Preferences {
  roles: string[]; // e.g. "Frontend Engineer"
  locations: string[]; // e.g. "Berlin", "Europe"
  remote: RemotePref;
  seniority: string; // free text: "junior", "senior", "staff"...
  salaryMin: number | null; // yearly, any currency the user used
  wants: string[]; // positive signals: "hands-on", "AI products", "small team"
}

export interface Profile {
  name: string;
  resumeText: string;
  prefs: Preferences;
  dealbreakers: string[]; // "fintech", "on-site 5 days", "crypto"
  github: GithubInsights | null;
}

export const emptyProfile = (): Profile => ({
  name: "",
  resumeText: "",
  prefs: { roles: [], locations: [], remote: "any", seniority: "", salaryMin: null, wants: [] },
  dealbreakers: [],
  github: null,
});

// ---------- Jobs ----------

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  url: string;
  source: "Remotive" | "Arbeitnow" | "Sample";
  tags: string[];
  description: string; // plain text, trimmed
  postedAt: string | null;
  salary: string | null;
}

export type FitLabel = "strong fit" | "fit" | "stretch";

export interface JobMatch {
  job: Job;
  label: FitLabel;
  score: number; // 0-100
  why: string[]; // reasons it fits, tied to experience and preferences
  missing: string[]; // what the candidate lacks or should check
  githubEvidence: string[]; // repos / activity that back the fit
}

export interface SetAside {
  job: Job;
  reason: string; // short tag, e.g. "fintech", "too junior", "on-site"
}

export interface JobSearchResult {
  matches: JobMatch[];
  setAside: SetAside[];
  scanned: number;
  sources: string[];
  note: string | null;
}

// ---------- Resume tailoring ----------

export interface ResumeEdit {
  id: string;
  section: string;
  original: string;
  revised: string;
  reason: string;
}

export interface TailorResult {
  summary: string;
  edits: ResumeEdit[];
}

// ---------- Fit check ----------

export interface FitReport {
  label: FitLabel | "not a fit";
  score: number;
  headline: string;
  strengths: string[];
  gaps: string[];
  githubEvidence: string[];
  questionsToAsk: string[];
  dealbreakerHits: string[];
}

// ---------- GitHub ----------

export interface GithubLanguage {
  name: string;
  bytes: number;
  share: number; // 0-1 across the analyzed repos
  repos: number;
}

export interface GithubRepo {
  name: string;
  description: string | null;
  url: string;
  stars: number;
  forks: number;
  language: string | null;
  topics: string[];
  pushedAt: string;
  createdAt: string;
  isFork: boolean;
  homepage: string | null;
  sizeKb: number;
  languages: Record<string, number>;
  readme: string | null; // first ~1,500 chars, top repos only
}

export interface GithubStats {
  user: {
    login: string;
    name: string | null;
    avatarUrl: string;
    bio: string | null;
    company: string | null;
    location: string | null;
    blog: string | null;
    followers: number;
    following: number;
    publicRepos: number;
    createdAt: string;
    hireable: boolean | null;
    htmlUrl: string;
  };
  accountAgeYears: number;
  languages: GithubLanguage[];
  repos: GithubRepo[]; // original repos, ranked
  totals: { stars: number; forks: number; originalRepos: number; forkedRepos: number };
  topics: { name: string; count: number }[];
  activity: {
    eventsAnalyzed: number;
    pushes: number;
    commits: number;
    pullRequestsOpened: number;
    reviews: number;
    issues: number;
    activeDays: number;
    lastActive: string | null;
    externalRepos: string[]; // repos owned by others they contributed to recently
    weekdayHistogram: number[]; // Sun..Sat
  };
  pullRequests: { total: number; merged: number } | null;
  contributions: { totalLastYear: number; weeks: number[] } | null; // needs GITHUB_TOKEN
  fetchedAt: string;
  warnings: string[];
}

export type SkillLevel = "expert" | "strong" | "working" | "familiar";

export interface GithubSkill {
  name: string;
  level: SkillLevel;
  evidence: string[]; // repo names or activity facts
}

export interface GithubAnalysis {
  headline: string;
  seniority: string;
  summary: string;
  skills: GithubSkill[];
  strengths: string[];
  growthAreas: string[];
  workStyle: string[];
  suggestedRoles: string[];
  searchKeywords: string[];
  resumeCrossCheck: {
    confirmed: string[]; // resume claims GitHub backs up
    unverified: string[]; // resume claims with no public evidence
    missingFromResume: string[]; // GitHub strengths the resume undersells
  };
}

export interface GithubInsights {
  stats: GithubStats;
  analysis: GithubAnalysis;
  mode: "claude" | "mock";
}

// ---------- Chat ----------

export type ChatAction = "none" | "find_jobs" | "tailor_resume" | "check_fit" | "analyze_github";

export interface ProfileUpdate {
  name: string | null;
  addRoles: string[];
  addLocations: string[];
  remote: RemotePref | null;
  seniority: string | null;
  salaryMin: number | null;
  addWants: string[];
  addDealbreakers: string[];
  removeDealbreakers: string[];
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ChatResponse {
  reply: string;
  update: ProfileUpdate;
  action: ChatAction;
  githubUsername: string | null;
  mode: "claude" | "mock";
}

// ---------- Recruiter shortlist ----------

export interface ShortlistEntry {
  login: string;
  name: string | null;
  avatarUrl: string;
  label: FitLabel | "not a fit";
  score: number;
  why: string[];
  questions: string[];
  topSkills: string[];
}
