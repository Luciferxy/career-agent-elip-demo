import * as z from "zod";
import { askJSON, hasClaude } from "./llm";
import { statsDigest } from "./github";
import * as mock from "./mock";
import type {
  ChatResponse,
  ChatTurn,
  FitReport,
  GithubAnalysis,
  GithubInsights,
  GithubStats,
  Job,
  JobMatch,
  JobSearchResult,
  Profile,
  SetAside,
  ShortlistEntry,
  TailorResult,
} from "./types";
import { clip, findSkills, uniq } from "./text";

// The career agent's "brain": each feature is one structured Claude call with
// a deterministic mock fallback, so the app works with or without an API key.

const PERSONA = `You are a career agent for one candidate, in an interview demo app.
You work for the candidate: you find roles around what they want next, respect their dealbreakers, explain every match (why it fits and what still needs checking), and never invent experience.
Write plainly, warmly and briefly. No hype, no emojis.`;

export function profileDigest(p: Profile): string {
  const pr = p.prefs;
  const lines = [
    p.name ? `Name: ${p.name}` : "",
    pr.roles.length ? `Target roles: ${pr.roles.join(", ")}` : "Target roles: not stated yet",
    pr.seniority ? `Seniority: ${pr.seniority}` : "",
    pr.locations.length ? `Locations: ${pr.locations.join(", ")}` : "",
    `Work mode: ${pr.remote}`,
    pr.salaryMin ? `Minimum salary: ${pr.salaryMin}` : "",
    pr.wants.length ? `Wants: ${pr.wants.join("; ")}` : "",
    p.dealbreakers.length ? `Dealbreakers (never show roles that cross these): ${p.dealbreakers.join("; ")}` : "Dealbreakers: none stated",
    p.resumeText ? `Resume:\n${clip(p.resumeText, 6000)}` : "Resume: not uploaded yet",
  ];
  if (p.github) {
    const a = p.github.analysis;
    lines.push(
      `GitHub (${p.github.stats.user.login}) analysis: ${a.headline}. Seniority signal: ${a.seniority}.`,
      `GitHub-proven skills: ${a.skills.map((s) => `${s.name} (${s.level}; ${s.evidence.slice(0, 2).join(", ")})`).join("; ")}`,
      `GitHub strengths: ${a.strengths.join("; ")}`,
    );
  }
  return lines.filter(Boolean).join("\n");
}

// ---------------------------------------------------------------- chat

const ChatSchema = z.object({
  reply: z.string().describe("What you say back to the candidate. 1-4 short sentences."),
  update: z.object({
    name: z.string().nullable(),
    addRoles: z.array(z.string()),
    addLocations: z.array(z.string()),
    remote: z.enum(["remote", "hybrid", "onsite", "any"]).nullable(),
    seniority: z.string().nullable(),
    salaryMin: z.number().nullable(),
    addWants: z.array(z.string()),
    addDealbreakers: z.array(z.string()),
    removeDealbreakers: z.array(z.string()),
  }),
  action: z.enum(["none", "find_jobs", "tailor_resume", "check_fit", "analyze_github"]),
  githubUsername: z.string().nullable(),
});

export async function chatTurn(history: ChatTurn[], message: string, profile: Profile): Promise<ChatResponse> {
  if (!hasClaude()) return mock.chatTurn(message, profile);
  const system = `${PERSONA}

Your job in chat:
1. Learn what the candidate wants next: roles, seniority, locations, remote/hybrid/on-site, salary floor, what they want more of, and dealbreakers (things they'd never accept, e.g. "fintech", "on-site 5 days", "crypto").
2. Record anything new in "update". Only record what the candidate actually said in their latest message. Keep dealbreakers short (1-4 words).
3. Pick an "action" when the candidate asks for it or clearly would want it now:
   - find_jobs: they want roles / matches / "what's out there".
   - tailor_resume: they want the resume adapted to a role.
   - check_fit: they pasted a job description or asked whether they fit a role.
   - analyze_github: they gave a GitHub username or profile link (put it in githubUsername).
   Otherwise "none", and ask one useful follow-up question.
4. If no resume is uploaded yet and it matters, suggest uploading it (button above the chat). Suggest connecting GitHub if it isn't analyzed yet and they are technical.

What you already know about the candidate:
${profileDigest(profile)}`;
  const out = await askJSON({
    system,
    history: history.slice(-12),
    user: message,
    schema: ChatSchema,
    effort: "low",
    maxTokens: 4000,
  });
  return { ...out, mode: "claude" };
}

// ---------------------------------------------------------------- GitHub

const SkillLevel = z.enum(["expert", "strong", "working", "familiar"]);
const GithubSchema = z.object({
  headline: z.string().describe("One line, e.g. 'Full-stack TypeScript engineer with open-source AI tooling'"),
  seniority: z.string().describe("Seniority signal with a short justification, e.g. 'Mid-level: 4 years of steady output, ...'"),
  summary: z.string().describe("3-5 sentences a recruiter could read."),
  skills: z
    .array(z.object({ name: z.string(), level: SkillLevel, evidence: z.array(z.string()) }))
    .describe("8-14 skills, strongest first. Evidence names specific repos or activity facts."),
  strengths: z.array(z.string()),
  growthAreas: z.array(z.string()),
  workStyle: z.array(z.string()).describe("Observed habits: shipping cadence, docs, tests, collaboration, OSS."),
  suggestedRoles: z.array(z.string()).describe("3-6 job titles this footprint supports."),
  searchKeywords: z.array(z.string()).describe("3-6 short job-board search terms."),
  resumeCrossCheck: z.object({
    confirmed: z.array(z.string()),
    unverified: z.array(z.string()),
    missingFromResume: z.array(z.string()),
  }),
});

export async function analyzeGithub(stats: GithubStats, resumeText: string): Promise<GithubInsights> {
  if (!hasClaude()) return { stats, analysis: mock.analyzeGithub(stats, resumeText), mode: "mock" };
  const analysis: GithubAnalysis = await askJSON({
    system: `You assess a software candidate from their public GitHub footprint for a career agent.
Be evidence-based: every skill must cite repos or activity facts from the data. Don't overclaim from small or old repos; a forked or tutorial repo is weak evidence. Absence of public code is not evidence of weakness (much work is private), so say "no public evidence" rather than "lacks".
For resumeCrossCheck: "confirmed" = resume claims backed by GitHub; "unverified" = resume claims with no public evidence; "missingFromResume" = things GitHub shows that the resume undersells. If there is no resume, return empty lists for confirmed/unverified and use missingFromResume for strong GitHub skills to add.`,
    user: `GitHub data:\n${statsDigest(stats)}\n\nResume:\n${resumeText ? clip(resumeText, 6000) : "(none provided)"}`,
    schema: GithubSchema,
    effort: "medium",
  });
  return { stats, analysis, mode: "claude" };
}

// ---------------------------------------------------------------- job matching

export function candidateSkills(p: Profile): string[] {
  const fromGithub = p.github?.analysis.skills.map((s) => s.name) ?? [];
  const fromLangs = p.github?.stats.languages.slice(0, 6).map((l) => l.name) ?? [];
  return uniq([...findSkills(p.resumeText), ...fromGithub, ...fromLangs, ...findSkills(p.prefs.roles.join(" "))]);
}

export function searchTerms(p: Profile, query?: string): string[] {
  if (query?.trim()) return [query.trim()];
  const terms = [...p.prefs.roles];
  if (p.github) terms.push(...p.github.analysis.searchKeywords.slice(0, 2));
  if (terms.length === 0) terms.push(...candidateSkills(p).slice(0, 2));
  return terms;
}

/** Deterministic pass: dealbreakers and work-mode, then a relevance score. */
export function prefilter(p: Profile, jobs: Job[]) {
  const setAside: SetAside[] = [];
  const kept: { job: Job; relevance: number }[] = [];
  const skills = candidateSkills(p);
  const roleWords = p.prefs.roles.flatMap((r) => r.toLowerCase().split(/\s+/)).filter((w) => w.length > 2);

  for (const job of jobs) {
    const hay = `${job.title} ${job.company} ${job.tags.join(" ")} ${job.location} ${job.description}`.toLowerCase();
    const hit = p.dealbreakers.find((d) => dealbreakerHit(d, hay, job));
    if (hit) {
      setAside.push({ job, reason: hit });
      continue;
    }
    const tooJunior = seniorityGap(p.prefs.seniority, job.title);
    if (tooJunior) {
      setAside.push({ job, reason: tooJunior });
      continue;
    }
    if (p.prefs.remote === "remote" && !job.remote) {
      setAside.push({ job, reason: "not remote" });
      continue;
    }
    const jobSkills = findSkills(`${job.title} ${job.tags.join(" ")} ${job.description}`);
    const overlap = jobSkills.filter((s) => skills.includes(s)).length;
    const title = job.title.toLowerCase();
    const roleHits = roleWords.filter((w) => title.includes(w)).length;
    const relevance = overlap * 2 + roleHits * 3 + (job.remote && p.prefs.remote !== "onsite" ? 1 : 0);
    kept.push({ job, relevance });
  }
  kept.sort((a, b) => b.relevance - a.relevance);
  return { kept, setAside };
}

const RANK: Record<string, number> = { intern: 0, junior: 1, entry: 1, mid: 2, senior: 3, lead: 4, staff: 4, principal: 5 };

/** Set aside roles clearly far from the candidate's level (two or more steps). */
function seniorityGap(seniority: string, title: string): string | null {
  const mine = Object.entries(RANK).find(([k]) => seniority.toLowerCase().includes(k))?.[1];
  if (mine === undefined) return null;
  const t = title.toLowerCase();
  const theirs = Object.entries(RANK).find(([k]) => new RegExp(`\\b${k}`).test(t))?.[1] ?? 2;
  if (mine - theirs >= 2) return "too junior";
  if (theirs - mine >= 2) return "too senior";
  return null;
}

function dealbreakerHit(d: string, hay: string, job: Job): boolean {
  const k = d.toLowerCase().trim();
  if (!k) return false;
  if (/on.?site|office|in.?person/.test(k)) return !job.remote && /on.?site|office|in.?person/.test(hay);
  if (/relocat/.test(k)) return /relocat/.test(hay);
  if (/junior|entry/.test(k)) return /junior|entry.level|intern/.test(job.title.toLowerCase());
  if (/crypto|web3|blockchain/.test(k)) return /crypto|web3|blockchain|defi|solidity/.test(hay);
  if (/fintech|finance|bank/.test(k)) return /fintech|payments|banking|trading|hedge fund/.test(hay);
  return hay.includes(k);
}

const RankSchema = z.object({
  jobs: z.array(
    z.object({
      id: z.string(),
      decision: z.enum(["keep", "set_aside"]),
      setAsideReason: z.string().nullable().describe("2-4 words, e.g. 'too junior', 'fintech', 'needs German'"),
      label: z.enum(["strong fit", "fit", "stretch"]).nullable(),
      score: z.number().describe("0-100 overall fit"),
      why: z.array(z.string()).describe("2-3 short reasons tied to the candidate's experience and stated wants"),
      missing: z.array(z.string()).describe("1-3 gaps or things to check before applying"),
      githubEvidence: z.array(z.string()).describe("0-2 GitHub repos/activity that support the fit; empty if none"),
    }),
  ),
});

export async function rankJobs(
  p: Profile,
  pool: { jobs: Job[]; sources: string[]; note: string | null },
): Promise<JobSearchResult> {
  const { kept, setAside } = prefilter(p, pool.jobs);
  const candidates = kept.slice(0, 15).map((k) => k.job);

  if (!hasClaude()) {
    const r = mock.rankJobs(p, candidates);
    return {
      matches: r.matches.slice(0, 6),
      setAside: [...setAside, ...r.setAside],
      scanned: pool.jobs.length,
      sources: pool.sources,
      note: pool.note,
    };
  }

  const listing = candidates
    .map(
      (j) =>
        `### id=${j.id}\n${j.title} at ${j.company} | ${j.location}${j.remote ? " | remote" : ""}${j.salary ? ` | ${j.salary}` : ""}\nTags: ${j.tags.slice(0, 8).join(", ")}\n${clip(j.description, 1200)}`,
    )
    .join("\n\n");

  const out = await askJSON({
    system: `${PERSONA}
Judge each listing for this candidate. Set aside anything that crosses a dealbreaker, needs a seniority clearly far from theirs, or doesn't match what they want, with a short reason. For kept jobs: "strong fit" means they could credibly apply today; "fit" means good with minor gaps; "stretch" means worth a look but a real reach. Be honest about gaps. Use GitHub evidence when it backs a skill the job needs. Return every id you were given.`,
    user: `Candidate:\n${profileDigest(p)}\n\nListings:\n${listing}`,
    schema: RankSchema,
    effort: "medium",
  });

  const byId = new Map(candidates.map((j) => [j.id, j]));
  const matches: JobMatch[] = [];
  for (const r of out.jobs) {
    const job = byId.get(r.id);
    if (!job) continue;
    if (r.decision === "set_aside" || !r.label) {
      setAside.push({ job, reason: r.setAsideReason || "not a fit" });
    } else {
      matches.push({ job, label: r.label, score: r.score, why: r.why, missing: r.missing, githubEvidence: r.githubEvidence });
    }
  }
  matches.sort((a, b) => b.score - a.score);
  return {
    matches: matches.slice(0, 6),
    setAside,
    scanned: pool.jobs.length,
    sources: pool.sources,
    note: pool.note,
  };
}

// ---------------------------------------------------------------- tailoring

const TailorSchema = z.object({
  summary: z.string().describe("One or two sentences on the overall approach."),
  edits: z.array(
    z.object({
      section: z.string(),
      original: z.string().describe("Exact text copied from the resume (a line or bullet)."),
      revised: z.string(),
      reason: z.string().describe("Why this edit helps for this role, in under 15 words."),
    }),
  ),
});

export async function tailorResume(p: Profile, job: { title: string; company: string; description: string }): Promise<TailorResult> {
  if (!p.resumeText.trim()) throw new Error("Upload or paste a resume first.");
  if (!hasClaude()) return mock.tailorResume(p, job);
  const out = await askJSON({
    system: `You tailor a resume to one role. Rules:
- Propose 4-8 targeted edits. Each "original" must be copied exactly from the resume so it can be replaced in place.
- Never invent employers, titles, dates, metrics or skills. You may reword, reorder emphasis, and surface real experience the role cares about.
- You may draw on the candidate's GitHub projects (listed below) to add a concrete detail to an existing line, naming the repo, but only when it is real.
- Keep the candidate's voice; prefer concrete verbs and outcomes.`,
    user: `Role: ${job.title} at ${job.company}\n${clip(job.description, 3000)}\n\nCandidate:\n${profileDigest(p)}`,
    schema: TailorSchema,
    effort: "medium",
  });
  return {
    summary: out.summary,
    edits: out.edits
      .filter((e) => p.resumeText.includes(e.original))
      .map((e, i) => ({ ...e, id: `e${i}` })),
  };
}

// ---------------------------------------------------------------- fit check

const FitSchema = z.object({
  label: z.enum(["strong fit", "fit", "stretch", "not a fit"]),
  score: z.number(),
  headline: z.string(),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  githubEvidence: z.array(z.string()),
  questionsToAsk: z.array(z.string()).describe("2-3 questions the candidate should ask the employer"),
  dealbreakerHits: z.array(z.string()),
});

export async function checkFit(p: Profile, jobText: string): Promise<FitReport> {
  if (!jobText.trim()) throw new Error("Paste a job description to check.");
  if (!hasClaude()) return mock.checkFit(p, jobText);
  return askJSON({
    system: `${PERSONA}\nAssess how well the candidate fits this job. Name concrete strengths and gaps, cite GitHub evidence where it exists, and flag any of their dealbreakers the job crosses.`,
    user: `Job description:\n${clip(jobText, 6000)}\n\nCandidate:\n${profileDigest(p)}`,
    schema: FitSchema,
    effort: "medium",
  });
}

// ---------------------------------------------------------------- recruiter shortlist

const ShortlistSchema = z.object({
  candidates: z.array(
    z.object({
      login: z.string(),
      label: z.enum(["strong fit", "fit", "stretch", "not a fit"]),
      score: z.number(),
      why: z.array(z.string()).describe("2-3 reasons, each tied to GitHub evidence"),
      questions: z.array(z.string()).describe("1-2 questions still worth asking"),
      topSkills: z.array(z.string()),
    }),
  ),
});

export async function shortlist(role: string, people: GithubInsights[]): Promise<ShortlistEntry[]> {
  if (!hasClaude()) return mock.shortlist(role, people);
  const digest = people
    .map((g) => `## ${g.stats.user.login}\n${g.analysis.headline}\nSkills: ${g.analysis.skills.map((s) => `${s.name} (${s.level})`).join(", ")}\n${statsDigest(g.stats)}`)
    .join("\n\n");
  const out = await askJSON({
    system: `You help a hiring manager build a shortlist from candidates' public GitHub work. Judge only job-relevant evidence. Never use or infer gender, age, religion, race, disability or national origin. Public GitHub is partial: private work exists, so phrase gaps as questions.`,
    user: `Role:\n${clip(role, 4000)}\n\nCandidates:\n${digest}`,
    schema: ShortlistSchema,
    effort: "medium",
  });
  const byLogin = new Map(people.map((g) => [g.stats.user.login.toLowerCase(), g]));
  return out.candidates
    .map((c) => {
      const g = byLogin.get(c.login.toLowerCase());
      return g ? { ...c, login: g.stats.user.login, name: g.stats.user.name, avatarUrl: g.stats.user.avatarUrl } : null;
    })
    .filter((x): x is ShortlistEntry => x !== null)
    .sort((a, b) => b.score - a.score);
}
