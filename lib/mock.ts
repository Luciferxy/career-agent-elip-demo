// Mock mode: rule-based stand-ins for every LLM call, used when
// NVIDIA_API_KEY / NIM_MODEL are not set. They are deliberately simple but use the same
// data, so the whole product can be clicked through offline.

import type {
  ChatResponse,
  FitLabel,
  FitReport,
  GithubAnalysis,
  GithubInsights,
  GithubStats,
  Job,
  JobMatch,
  Profile,
  ProfileUpdate,
  SetAside,
  ShortlistEntry,
  SkillLevel,
  TailorResult,
} from "./types";
import { daysAgo, findSkills, uniq } from "./text";

const emptyUpdate = (): ProfileUpdate => ({
  name: null,
  addRoles: [],
  addLocations: [],
  remote: null,
  seniority: null,
  salaryMin: null,
  addWants: [],
  addDealbreakers: [],
  removeDealbreakers: [],
});

const ROLE_RE =
  /\b((?:senior |junior |staff |lead |principal )?(?:frontend|front-end|backend|back-end|full[- ]?stack|software|ml|machine learning|ai|data|devops|platform|mobile|ios|android|product|design systems?)\s?(?:engineer|developer|scientist|designer|intern(?:ship)?))\b/gi;

export function chatTurn(message: string, profile: Profile): ChatResponse {
  const m = message.toLowerCase();
  const u = emptyUpdate();

  for (const match of message.matchAll(ROLE_RE)) u.addRoles.push(titleCase(match[1]));
  if (/\bremote\b/.test(m) && !/not remote|no remote/.test(m)) u.remote = "remote";
  else if (/hybrid/.test(m)) u.remote = "hybrid";
  else if (/on.?site|in office/.test(m) && !/no on.?site|not on.?site/.test(m)) u.remote = "onsite";
  const level = m.match(/\b(intern|junior|mid|senior|staff|lead|principal)\b/);
  if (level) u.seniority = level[1];
  const salary = m.match(/(\d{2,3})\s?(k|lpa|lakh)/);
  if (salary) u.salaryMin = Number(salary[1]) * (salary[2] === "k" ? 1000 : 100000);

  // "no fintech", "not crypto", "never on-site", "outside fintech", "avoid ..."
  for (const d of message.matchAll(/\b(?:no|not|never|avoid|outside(?: of)?|without)\s+([a-z0-9][a-z0-9 \-/]{1,24}?)(?=[,.;!?]|$| and | or )/gi)) {
    const phrase = d[1].trim().toLowerCase();
    if (!/^(a|the|sure|really|too|very|much)\b/.test(phrase)) u.addDealbreakers.push(phrase);
  }
  for (const loc of message.matchAll(/\b(?:in|based in|from|near)\s+([A-Z][a-zA-Z]+(?: [A-Z][a-zA-Z]+)?)/g)) {
    u.addLocations.push(loc[1]);
  }
  for (const w of message.matchAll(/\b(?:i want|i'd like|looking for|more)\s+([a-z][a-z \-]{3,40}?)(?=[,.;!?]|$)/gi)) {
    const want = w[1].trim();
    if (!new RegExp(ROLE_RE.source, "i").test(want)) u.addWants.push(want);
  }

  const gh = message.match(/github\.com\/([A-Za-z0-9-]+)|github(?: username| user| handle)?(?: is)?\s*[:@]?\s*@?([A-Za-z0-9-]{2,39})\b/i);
  const githubUsername = gh ? (gh[1] ?? gh[2]) : null;

  let action: ChatResponse["action"] = "none";
  if (githubUsername) action = "analyze_github";
  else if (/tailor|rewrite my resume|adapt my resume/.test(m)) action = "tailor_resume";
  else if (/do i fit|check my fit|am i a fit|job description/.test(m) || message.length > 600) action = "check_fit";
  else if (/find|show|search|jobs|roles|matches|openings/.test(m)) action = "find_jobs";

  const learned = [
    ...u.addRoles.map((r) => `role: ${r}`),
    u.remote ? `work mode: ${u.remote}` : "",
    u.seniority ? `level: ${u.seniority}` : "",
    ...u.addDealbreakers.map((d) => `dealbreaker: ${d}`),
    ...u.addLocations.map((l) => `location: ${l}`),
  ].filter(Boolean);

  let reply: string;
  if (action === "analyze_github") reply = `Reading the public GitHub profile of ${githubUsername} now.`;
  else if (action === "find_jobs") reply = "Looking through new roles with your preferences in mind.";
  else if (action === "tailor_resume") reply = "Pick a match below and press “Tailor resume”, and I'll propose edits you can accept one by one.";
  else if (action === "check_fit") reply = "Paste the job description in the fit checker and I'll tell you how you line up.";
  else if (learned.length) reply = `Got it: ${learned.join(", ")}. Anything you'd never take? Ask me to find jobs when you're ready.`;
  else if (!profile.resumeText) reply = "Tell me what you want next, and upload your resume so I can match on your real experience.";
  else reply = "What do you want more of in your next role, and what would you never accept?";

  return { reply, update: u, action, githubUsername, mode: "mock" };
}

function titleCase(s: string) {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

// ---------------------------------------------------------------- GitHub

export function analyzeGithub(s: GithubStats, resumeText: string): GithubAnalysis {
  const totalCommits = s.activity.commits;
  const langSkills = s.languages.slice(0, 6).map((l) => {
    const level: SkillLevel =
      l.share > 0.35 && l.repos >= 4 ? "expert" : l.share > 0.15 || l.repos >= 3 ? "strong" : l.share > 0.05 ? "working" : "familiar";
    const repos = s.repos.filter((r) => r.languages[l.name]).slice(0, 3).map((r) => r.name);
    return { name: l.name, level, evidence: repos.length ? repos : [`${l.repos} repos`] };
  });
  const textSkills = findSkills(
    s.repos.map((r) => `${r.name} ${r.description ?? ""} ${r.topics.join(" ")} ${r.readme ?? ""}`).join(" "),
  )
    .filter((k) => !langSkills.some((l) => l.name === k))
    .slice(0, 6)
    .map((name) => ({
      name,
      level: "working" as SkillLevel,
      evidence: s.repos
        .filter((r) => findSkills(`${r.description ?? ""} ${r.topics.join(" ")} ${r.readme ?? ""}`).includes(name))
        .slice(0, 2)
        .map((r) => r.name),
    }));
  const skills = [...langSkills, ...textSkills];

  const years = s.accountAgeYears;
  const seniority =
    years >= 7 && (s.totals.stars > 200 || s.pullRequests?.merged! > 150)
      ? "Senior: long track record and visible impact"
      : years >= 3 && s.totals.originalRepos >= 10
        ? "Mid-level: several years of steady public work"
        : "Early-career: a growing public footprint";

  const resumeSkills = findSkills(resumeText);
  const ghNames = skills.map((x) => x.name);
  const top = s.repos[0];
  const primary = s.languages[0]?.name ?? "software";
  return {
    headline: `${primary} developer with ${s.totals.originalRepos} original repos and ${s.totals.stars} stars`,
    seniority,
    summary: `${s.user.name ?? s.user.login} has been on GitHub for ${years} years and mostly writes ${s.languages
      .slice(0, 3)
      .map((l) => l.name)
      .join(", ")}. ${top ? `Their most notable project is ${top.name}${top.description ? ` (${top.description})` : ""}.` : ""} In the last 90 days they made ${totalCommits} commits across ${s.activity.activeDays} active days.`,
    skills,
    strengths: [
      s.totals.stars > 50 ? `Projects others use (${s.totals.stars} stars)` : "",
      s.activity.activeDays > 20 ? `Consistent recent activity (${s.activity.activeDays} active days in 90)` : "",
      s.activity.externalRepos.length ? `Contributes beyond own repos (${s.activity.externalRepos.slice(0, 3).join(", ")})` : "",
      s.pullRequests && s.pullRequests.merged > 10 ? `${s.pullRequests.merged} merged pull requests` : "",
      s.repos.some((r) => r.homepage) ? "Ships projects with live demos" : "",
    ].filter(Boolean),
    growthAreas: [
      s.activity.reviews === 0 ? "No recent public code reviews" : "",
      s.repos.filter((r) => r.description).length < s.repos.length / 2 ? "Many repos lack descriptions" : "",
      s.totals.originalRepos < 5 ? "Small public portfolio" : "",
    ].filter(Boolean),
    workStyle: [
      `Most active on ${["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"][s.activity.weekdayHistogram.indexOf(Math.max(...s.activity.weekdayHistogram))]}`,
      s.activity.pullRequestsOpened > 0 ? "Works through pull requests" : "Pushes directly; few PRs",
    ],
    suggestedRoles: suggestRoles(ghNames),
    searchKeywords: uniq([primary.toLowerCase(), ...suggestRoles(ghNames).map((r) => r.toLowerCase())]).slice(0, 4),
    resumeCrossCheck: {
      confirmed: resumeSkills.filter((k) => ghNames.includes(k)),
      unverified: resumeSkills.filter((k) => !ghNames.includes(k)).slice(0, 8),
      missingFromResume: ghNames.filter((k) => !resumeSkills.includes(k)),
    },
  };
}

function suggestRoles(skills: string[]): string[] {
  const has = (...k: string[]) => k.some((x) => skills.includes(x));
  const roles: string[] = [];
  if (has("React", "Vue", "Angular", "Svelte", "CSS", "HTML")) roles.push("Frontend Engineer");
  if (has("Node.js", "Django", "FastAPI", "Go", "Java", "Spring", "Rails", "PostgreSQL")) roles.push("Backend Engineer");
  if (roles.length === 2 || has("Next.js")) roles.push("Full-Stack Engineer");
  if (has("LLMs", "Machine Learning", "Deep Learning")) roles.push("AI Engineer");
  if (has("Kubernetes", "Terraform", "Docker", "AWS")) roles.push("Platform Engineer");
  if (has("iOS", "Android", "Swift", "Kotlin", "Flutter", "React Native")) roles.push("Mobile Engineer");
  if (has("Data Engineering", "Data Analysis")) roles.push("Data Engineer");
  if (roles.length === 0) roles.push("Software Engineer");
  return roles;
}

// ---------------------------------------------------------------- jobs

export function rankJobs(p: Profile, jobs: Job[]): { matches: JobMatch[]; setAside: SetAside[] } {
  const mine = uniq([
    ...findSkills(p.resumeText),
    ...(p.github?.analysis.skills.map((s) => s.name) ?? []),
  ]);
  const matches: JobMatch[] = [];
  const setAside: SetAside[] = [];
  for (const job of jobs) {
    const needs = findSkills(`${job.title} ${job.tags.join(" ")} ${job.description}`);
    const have = needs.filter((k) => mine.includes(k));
    const lack = needs.filter((k) => !mine.includes(k));
    const coverage = needs.length ? have.length / needs.length : 0.3;
    const score = Math.round(30 + coverage * 60 + (p.prefs.roles.some((r) => job.title.toLowerCase().includes(r.toLowerCase().split(" ").pop() ?? "")) ? 10 : 0));
    if (score < 40) {
      setAside.push({ job, reason: "low skill overlap" });
      continue;
    }
    const label: FitLabel = score >= 75 ? "strong fit" : score >= 58 ? "fit" : "stretch";
    const ghEvidence = p.github
      ? p.github.analysis.skills
          .filter((s) => have.includes(s.name))
          .slice(0, 2)
          .map((s) => `${s.name}: ${s.evidence.slice(0, 2).join(", ")}`)
      : [];
    matches.push({
      job,
      label,
      score,
      why: [
        have.length ? `You have ${have.slice(0, 4).join(", ")}` : "General match on the role",
        job.remote && p.prefs.remote === "remote" ? "Remote, as you asked" : `${job.location}`,
      ],
      missing: lack.length ? [`Not shown: ${lack.slice(0, 3).join(", ")}`] : ["Check team size and scope"],
      githubEvidence: ghEvidence,
    });
  }
  matches.sort((a, b) => b.score - a.score);
  return { matches, setAside };
}

export function tailorResume(p: Profile, job: { title: string; description: string }): TailorResult {
  const needs = findSkills(`${job.title} ${job.description}`);
  const lines = p.resumeText.split("\n").map((l) => l.trim()).filter((l) => l.length > 25);
  const edits = lines
    .map((line) => ({ line, hits: findSkills(line).filter((k) => needs.includes(k)) }))
    .filter((x) => x.hits.length > 0)
    .slice(0, 5)
    .map((x, i) => ({
      id: `e${i}`,
      section: "Experience",
      original: x.line,
      revised: `${x.line.replace(/\.$/, "")}, using ${x.hits.join(" and ")} (relevant to this ${job.title} role).`,
      reason: `Surfaces ${x.hits.join(", ")}, which the role asks for.`,
    }));
  return {
    summary:
      edits.length > 0
        ? "Mock mode: I highlighted lines that already mention skills this role needs. Add an API key for real rewrites."
        : "Mock mode found no lines to emphasise. Add an API key for real rewrites.",
    edits,
  };
}

export function checkFit(p: Profile, jobText: string): FitReport {
  const needs = findSkills(jobText);
  const mine = uniq([...findSkills(p.resumeText), ...(p.github?.analysis.skills.map((s) => s.name) ?? [])]);
  const have = needs.filter((k) => mine.includes(k));
  const lack = needs.filter((k) => !mine.includes(k));
  const score = needs.length ? Math.round((have.length / needs.length) * 100) : 50;
  const hits = p.dealbreakers.filter((d) => jobText.toLowerCase().includes(d.toLowerCase()));
  return {
    label: hits.length ? "not a fit" : score >= 75 ? "strong fit" : score >= 55 ? "fit" : score >= 35 ? "stretch" : "not a fit",
    score,
    headline: `You cover ${have.length} of ${needs.length} skills this job mentions.`,
    strengths: have.map((k) => `Has ${k}`),
    gaps: lack.map((k) => `No evidence of ${k}`),
    githubEvidence:
      p.github?.analysis.skills.filter((s) => have.includes(s.name)).map((s) => `${s.name}: ${s.evidence.join(", ")}`) ?? [],
    questionsToAsk: ["What does success look like in the first 90 days?", "How is the team structured?"],
    dealbreakerHits: hits,
  };
}

export function shortlist(role: string, people: GithubInsights[]): ShortlistEntry[] {
  const needs = findSkills(role);
  return people
    .map((g) => {
      const skills = g.analysis.skills.map((s) => s.name);
      const have = needs.filter((k) => skills.includes(k));
      const recent = daysAgo(g.stats.activity.lastActive);
      const score = Math.round((needs.length ? have.length / needs.length : 0.5) * 80 + (recent !== null && recent < 30 ? 15 : 0));
      const label: ShortlistEntry["label"] = score >= 75 ? "strong fit" : score >= 55 ? "fit" : score >= 35 ? "stretch" : "not a fit";
      return {
        login: g.stats.user.login,
        name: g.stats.user.name,
        avatarUrl: g.stats.user.avatarUrl,
        label,
        score,
        why: [
          have.length ? `Public work in ${have.join(", ")}` : "Few of the role's skills show publicly",
          `${g.stats.totals.originalRepos} original repos, ${g.stats.totals.stars} stars`,
          recent !== null ? `Last active ${recent} days ago` : "No recent public activity",
        ],
        questions: needs.filter((k) => !skills.includes(k)).slice(0, 2).map((k) => `Any private or work experience with ${k}?`),
        topSkills: skills.slice(0, 5),
      };
    })
    .sort((a, b) => b.score - a.score);
}
