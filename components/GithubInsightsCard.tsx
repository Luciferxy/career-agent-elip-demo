"use client";
import type { GithubInsights } from "@/lib/types";

// Full GitHub insights view: identity, headline numbers, languages, skills
// with evidence, strengths/gaps, resume cross-check, activity, top repos.

export function GithubInsightsCard({ g, compact = false }: { g: GithubInsights; compact?: boolean }) {
  const { stats: s, analysis: a } = g;
  const maxWeek = s.contributions ? Math.max(1, ...s.contributions.weeks) : 1;
  return (
    <div className="card block">
      <div className="gh-head">
        <img src={s.user.avatarUrl} alt="" />
        <div style={{ flex: 1 }}>
          <h3 style={{ fontSize: 19 }}>
            {s.user.name ?? s.user.login}{" "}
            <a href={s.user.htmlUrl} target="_blank" rel="noreferrer" style={{ fontSize: 14, fontFamily: "var(--sans)" }}>
              @{s.user.login}
            </a>
          </h3>
          <div className="hint">{a.headline}</div>
        </div>
        <span className="chip good" title="How seniority was judged">{a.seniority.split(":")[0]}</span>
      </div>

      <div className="gh-stats">
        <Stat n={s.totals.originalRepos} l="original repos" />
        <Stat n={s.totals.stars} l="stars earned" />
        <Stat n={s.activity.commits} l="commits, 90 days" />
        <Stat n={s.pullRequests ? s.pullRequests.merged : s.activity.pullRequestsOpened} l={s.pullRequests ? "merged PRs" : "PRs, 90 days"} />
      </div>

      <p style={{ margin: "4px 0 12px" }}>{a.summary}</p>

      <div className="cols">
        <div>
          <div className="section-title">Skills, with evidence</div>
          {a.skills.slice(0, compact ? 6 : 14).map((sk) => (
            <div className="skill" key={sk.name}>
              <span>
                {sk.name}
                <span className={`lvl ${sk.level}`}>{sk.level}</span>
              </span>
              <span className="ev">{sk.evidence.slice(0, 3).join(", ")}</span>
            </div>
          ))}
        </div>
        <div>
          <div className="section-title">Languages by code volume</div>
          <div className="bars" style={{ marginTop: 6 }}>
            {s.languages.slice(0, 7).map((l) => (
              <div className="bar-row" key={l.name}>
                <span>{l.name}</span>
                <span className="bar">
                  <i style={{ width: `${Math.max(3, l.share * 100)}%` }} />
                </span>
                <span className="hint">{Math.round(l.share * 100)}%</span>
              </div>
            ))}
          </div>
          {s.contributions && (
            <>
              <div className="section-title" style={{ marginTop: 14 }}>
                {s.contributions.totalLastYear} contributions, last year
              </div>
              <div className="heat">
                {s.contributions.weeks.slice(-53).map((w, i) => (
                  <i key={i} style={{ background: w ? `rgba(31,95,74,${0.15 + 0.85 * (w / maxWeek)})` : undefined }} title={`${w}`} />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {!compact && (
        <>
          <div className="cols" style={{ marginTop: 14 }}>
            <div>
              <div className="section-title">Strengths</div>
              <ul className="list">{a.strengths.map((x) => <li key={x}>{x}</li>)}</ul>
              <div className="section-title" style={{ marginTop: 10 }}>Work style</div>
              <ul className="list">{a.workStyle.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
            <div>
              <div className="section-title">Worth exploring</div>
              <ul className="list">{a.growthAreas.map((x) => <li key={x}>{x}</li>)}</ul>
              <div className="section-title" style={{ marginTop: 10 }}>Roles this supports</div>
              <div className="chips" style={{ marginTop: 4 }}>
                {a.suggestedRoles.map((r) => <span className="chip" key={r}>{r}</span>)}
              </div>
            </div>
          </div>

          <div style={{ marginTop: 14 }}>
            <div className="section-title">Resume vs GitHub</div>
            <div className="chips" style={{ marginTop: 6 }}>
              {a.resumeCrossCheck.confirmed.map((x) => <span className="chip good" key={`c${x}`} title="Backed by public code">✓ {x}</span>)}
              {a.resumeCrossCheck.missingFromResume.map((x) => <span className="chip warn" key={`m${x}`} title="Shown on GitHub, missing from resume">+ {x}</span>)}
              {a.resumeCrossCheck.unverified.map((x) => <span className="chip" key={`u${x}`} title="On resume, no public evidence (may be private work)">? {x}</span>)}
            </div>
            <div className="hint" style={{ marginTop: 4 }}>✓ confirmed by public code · + on GitHub but not on the resume · ? no public evidence (could be private work)</div>
          </div>

          <div className="cols" style={{ marginTop: 14 }}>
            <div>
              <div className="section-title">Top repositories</div>
              {s.repos.slice(0, 5).map((r) => (
                <div className="repo" key={r.name}>
                  <a href={r.url} target="_blank" rel="noreferrer">{r.name}</a> <small>★{r.stars} · {r.language ?? "?"} · pushed {r.pushedAt.slice(0, 10)}</small>
                  {r.description && <div className="hint">{r.description}</div>}
                </div>
              ))}
            </div>
            <div>
              <div className="section-title">Recent activity (90 days)</div>
              <ul className="list">
                <li>{s.activity.activeDays} active days, last active {s.activity.lastActive?.slice(0, 10) ?? "unknown"}</li>
                <li>{s.activity.pushes} pushes, {s.activity.pullRequestsOpened} PRs opened, {s.activity.reviews} reviews</li>
                {s.activity.externalRepos.length > 0 && <li>Contributed to: {s.activity.externalRepos.slice(0, 5).join(", ")}</li>}
                <li>Account age: {s.accountAgeYears} years · {s.user.followers} followers</li>
              </ul>
            </div>
          </div>
          {s.warnings.length > 0 && <div className="hint" style={{ marginTop: 10 }}>{s.warnings.join(" ")}</div>}
          {g.mode === "mock" && <div className="hint">Mock mode: skills are inferred with rules. Add NVIDIA_API_KEY and NIM_MODEL for the model's reading of the code and READMEs.</div>}
        </>
      )}
    </div>
  );
}

function Stat({ n, l }: { n: number; l: string }) {
  return (
    <div className="gh-stat">
      <b>{n.toLocaleString()}</b>
      <span>{l}</span>
    </div>
  );
}
