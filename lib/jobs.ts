import type { Job } from "./types";
import { SAMPLE_JOBS } from "./sampleJobs";
import { clip, stripHtml, uniq } from "./text";

// Public job sources. Both are free and keyless:
//  - Remotive: https://remotive.com/api-documentation (remote jobs; we link back and credit them)
//  - Arbeitnow: https://www.arbeitnow.com/api/job-board-api (EU-heavy, remote + on-site)
// If both fail, the fictional SAMPLE_JOBS keep the demo working.

const TIMEOUT_MS = 8000;

async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "User-Agent": "career-agent-demo" },
    next: { revalidate: 3600 }, // Remotive asks for at most a few calls a day
  } as RequestInit);
  if (!res.ok) throw new Error(`${new URL(url).host} returned ${res.status}`);
  return (await res.json()) as T;
}

interface RemotiveJob {
  id: number;
  url: string;
  title: string;
  company_name: string;
  tags: string[];
  publication_date: string;
  candidate_required_location: string;
  salary: string;
  description: string;
}

async function fromRemotive(term: string): Promise<Job[]> {
  const q = new URLSearchParams({ search: term, limit: "40" });
  const data = await getJSON<{ jobs: RemotiveJob[] }>(`https://remotive.com/api/remote-jobs?${q}`);
  return data.jobs.map((r) => ({
    id: `remotive-${r.id}`,
    title: r.title,
    company: r.company_name,
    location: r.candidate_required_location || "Remote",
    remote: true,
    url: r.url,
    source: "Remotive" as const,
    tags: r.tags ?? [],
    description: clip(stripHtml(r.description ?? ""), 2500),
    postedAt: r.publication_date ?? null,
    salary: r.salary || null,
  }));
}

interface ArbeitnowJob {
  slug: string;
  company_name: string;
  title: string;
  description: string;
  remote: boolean;
  url: string;
  tags: string[];
  location: string;
  created_at: number;
}

async function fromArbeitnow(page: number): Promise<Job[]> {
  const data = await getJSON<{ data: ArbeitnowJob[] }>(
    `https://www.arbeitnow.com/api/job-board-api?page=${page}`,
  );
  return data.data.map((a) => ({
    id: `arbeitnow-${a.slug}`,
    title: a.title,
    company: a.company_name,
    location: a.location || (a.remote ? "Remote" : "—"),
    remote: Boolean(a.remote),
    url: a.url,
    source: "Arbeitnow" as const,
    tags: a.tags ?? [],
    description: clip(stripHtml(a.description ?? ""), 2500),
    postedAt: a.created_at ? new Date(a.created_at * 1000).toISOString() : null,
    salary: null,
  }));
}

export interface JobPool {
  jobs: Job[];
  sources: string[];
  note: string | null;
}

/** Gather a pool of listings for the given search terms. */
export async function gatherJobs(terms: string[]): Promise<JobPool> {
  const searchTerms = uniq(terms.map((t) => t.trim().toLowerCase()).filter(Boolean)).slice(0, 3);
  if (searchTerms.length === 0) searchTerms.push("software engineer");

  const tasks: Promise<Job[]>[] = [
    ...searchTerms.map((t) => fromRemotive(t)),
    fromArbeitnow(1),
    fromArbeitnow(2),
  ];
  const settled = await Promise.allSettled(tasks);

  const jobs: Job[] = [];
  const sources = new Set<string>();
  const failures: string[] = [];
  for (const s of settled) {
    if (s.status === "fulfilled") {
      for (const job of s.value) {
        jobs.push(job);
        sources.add(job.source);
      }
    } else {
      failures.push(String(s.reason?.message ?? s.reason));
    }
  }

  const deduped = dedupe(jobs);
  if (deduped.length === 0) {
    return {
      jobs: SAMPLE_JOBS,
      sources: ["Sample"],
      note: `Live job boards were unreachable (${uniq(failures).join("; ") || "no results"}), so these are fictional sample listings.`,
    };
  }
  return { jobs: deduped, sources: Array.from(sources), note: null };
}

function dedupe(jobs: Job[]): Job[] {
  const seen = new Set<string>();
  return jobs.filter((job) => {
    const key = `${job.title}|${job.company}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
