"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { GithubInsightsCard } from "@/components/GithubInsightsCard";
import type { GithubInsights, ShortlistEntry } from "@/lib/types";

// Recruiter side: describe a role, give candidate GitHub usernames, get a
// shortlist with a reason for each person and questions still worth asking.
// Contact happens only after the candidate agrees to an introduction.

interface Result {
  entries: ShortlistEntry[];
  people: GithubInsights[];
  skipped: string[];
}

const EXAMPLE_ROLE = `Senior Full-Stack Engineer (AI products), remote.
We build LLM-powered tools. You'll ship features end to end: TypeScript/React front end, Node.js or Python APIs, PostgreSQL, and LLM integrations (retrieval, evals). Open-source work is a plus.`;

const KEY = "career-agent.recruiter.v1";

export default function RecruiterPage() {
  const [role, setRole] = useState("");
  const [usernames, setUsernames] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [intros, setIntros] = useState<Record<string, "requested">>({});

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "{}");
      if (s.role) setRole(s.role);
      if (s.usernames) setUsernames(s.usernames);
      if (s.intros) setIntros(s.intros);
    } catch {}
  }, []);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ role, usernames, intros }));
  }, [role, usernames, intros]);

  async function build() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const list = usernames.split(/[\s,]+/).filter(Boolean);
      setResult(await api<Result>("/api/shortlist", { role, usernames: list }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const label = (l: string) => (l === "strong fit" ? "strong" : l === "fit" ? "fit" : l === "stretch" ? "stretch" : "no");

  return (
    <div className="page">
      <div>
        <h1>Hiring? Get a shortlist, each person with a reason.</h1>
        <p className="hint">
          Describe the role and add candidates&apos; GitHub usernames (up to 8). The agent reads their public code and activity, ranks them against the role, explains each pick, and lists the questions public code can&apos;t answer. Only job-relevant evidence is used.
        </p>
      </div>

      <div className="card">
        <div className="form-grid">
          <label>
            The role
            <textarea rows={7} value={role} onChange={(e) => setRole(e.target.value)} placeholder="Title, what they'll do, must-have skills, location" />
            <button className="btn small" style={{ alignSelf: "flex-start" }} onClick={() => setRole(EXAMPLE_ROLE)}>Use an example role</button>
          </label>
          <label>
            Candidate GitHub usernames
            <textarea rows={7} value={usernames} onChange={(e) => setUsernames(e.target.value)} placeholder={"one per line or comma-separated\ne.g. gaearon, sindresorhus"} />
            <span>Unauthenticated GitHub allows ~60 requests an hour; each candidate takes ~15. Set GITHUB_TOKEN for more.</span>
          </label>
        </div>
        <div style={{ marginTop: 12 }}>
          <button className="btn primary" onClick={build} disabled={busy || !role.trim() || !usernames.trim()}>
            {busy ? <><span className="spinner" />Reading their GitHub…</> : "Build shortlist"}
          </button>
        </div>
      </div>

      {error && <div className="msg error">{error}</div>}

      {result && (
        <div className="card">
          <div className="result-head">
            <h3>Shortlist</h3>
            <span className="hint">{result.entries.length} candidates ranked</span>
          </div>
          {result.skipped.length > 0 && <div className="note" style={{ marginBottom: 8 }}>Skipped: {result.skipped.join("; ")}</div>}
          {result.entries.map((c) => {
            const g = result.people.find((p) => p.stats.user.login === c.login);
            return (
              <div key={c.login}>
                <div className="cand">
                  <img src={c.avatarUrl} alt="" />
                  <div>
                    <div className="job-title">
                      {c.name ?? c.login}{" "}
                      <a href={`https://github.com/${c.login}`} target="_blank" rel="noreferrer" className="hint">@{c.login}</a>
                    </div>
                    <div className="chips" style={{ margin: "4px 0" }}>
                      {c.topSkills.map((s) => <span className="chip" key={s}>{s}</span>)}
                    </div>
                    <div className="reasons" style={{ marginTop: 6 }}>
                      <div>
                        <div className="k">Why they could fit</div>
                        <ul>{c.why.map((w) => <li key={w}>{w}</li>)}</ul>
                      </div>
                      <div>
                        <div className="k">Still worth asking</div>
                        <ul>{c.questions.map((w) => <li key={w}>{w}</li>)}</ul>
                      </div>
                    </div>
                    <div className="job-actions" style={{ marginTop: 8 }}>
                      <button className="btn small" onClick={() => setOpen(open === c.login ? null : c.login)}>
                        {open === c.login ? "Hide GitHub profile" : "View GitHub profile"}
                      </button>
                      <button className="btn small primary" disabled={!!intros[c.login]} onClick={() => setIntros({ ...intros, [c.login]: "requested" })}>
                        {intros[c.login] ? "Intro requested: waiting for their yes" : "Request intro"}
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="score">{Math.round(c.score)}</div>
                    <span className={`label ${label(c.label)}`}>{c.label}</span>
                  </div>
                </div>
                {open === c.login && g && <GithubInsightsCard g={g} />}
              </div>
            );
          })}
          <p className="hint" style={{ marginTop: 12 }}>
            A shortlist is not an introduction. Contact details are shared only after the candidate agrees.
          </p>
        </div>
      )}
    </div>
  );
}
