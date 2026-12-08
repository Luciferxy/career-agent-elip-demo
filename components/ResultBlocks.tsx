"use client";
import { useState } from "react";
import type { FitReport, Job, JobMatch, JobSearchResult, TailorResult } from "@/lib/types";

const labelClass = (l: string) => (l === "strong fit" ? "strong" : l === "fit" ? "fit" : l === "stretch" ? "stretch" : "no");

export function MatchesBlock({
  r,
  onTailor,
  onSave,
  saved,
}: {
  r: JobSearchResult;
  onTailor: (job: Job) => void;
  onSave: (m: JobMatch) => void;
  saved: Set<string>;
}) {
  return (
    <div className="card block">
      <div className="result-head">
        <h3>{r.matches.length ? `A few for you` : "No matches this time"}</h3>
        <span className="hint">
          Read {r.scanned} roles from {r.sources.join(" + ")} · kept {r.matches.length} · set aside {r.setAside.length}
        </span>
      </div>
      {r.note && <div className="note" style={{ marginBottom: 8 }}>{r.note}</div>}
      {r.matches.length === 0 && (
        <p className="hint">Nothing cleared your preferences and dealbreakers. That is fine: a quiet day beats a noisy one. Try loosening a filter or searching a different title.</p>
      )}
      {r.matches.map((m) => (
        <div className="job" key={m.job.id}>
          <div>
            <div className="job-title">
              {m.job.url.startsWith("http") ? (
                <a href={m.job.url} target="_blank" rel="noreferrer">{m.job.title}</a>
              ) : (
                m.job.title
              )}
            </div>
            <div className="job-meta">
              {m.job.company} · {m.job.location}
              {m.job.salary ? ` · ${m.job.salary}` : ""} · via {m.job.source}
            </div>
          </div>
          <span className={`label ${labelClass(m.label)}`}>{m.label} · {Math.round(m.score)}</span>
          <div className="reasons">
            <div>
              <div className="k">Why this role, why you</div>
              <ul>{m.why.map((w) => <li key={w}>{w}</li>)}</ul>
            </div>
            <div>
              <div className="k">What still needs checking</div>
              <ul>{m.missing.map((w) => <li key={w}>{w}</li>)}</ul>
            </div>
          </div>
          {m.githubEvidence.length > 0 && (
            <div className="gh-evidence">
              <b>GitHub evidence:</b> {m.githubEvidence.join(" · ")}
            </div>
          )}
          <div className="job-actions">
            <button className="btn small primary" onClick={() => onTailor(m.job)}>Tailor my resume</button>
            <button className="btn small" disabled={saved.has(m.job.id)} onClick={() => onSave(m)}>
              {saved.has(m.job.id) ? "Saved" : "Save"}
            </button>
          </div>
        </div>
      ))}
      {r.setAside.length > 0 && (
        <details className="aside">
          <summary>Set aside {r.setAside.length} roles, and why</summary>
          <div className="aside-list">
            {r.setAside.slice(0, 40).map((s) => (
              <div className="aside-row" key={s.job.id}>
                <span>{s.job.title} · {s.job.company}</span>
                <span className="chip bad">{s.reason}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

export function TailorBlock({ job, r, baseResume }: { job: Job; r: TailorResult; baseResume: string }) {
  const [state, setState] = useState<Record<string, "accepted" | "rejected" | undefined>>({});
  const accepted = r.edits.filter((e) => state[e.id] === "accepted");
  const tailored = accepted.reduce((text, e) => text.replace(e.original, e.revised), baseResume);
  const download = () => {
    const blob = new Blob([tailored], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `resume-${job.company.replace(/\W+/g, "-").toLowerCase()}.txt`;
    a.click();
  };
  return (
    <div className="card block">
      <div className="result-head">
        <h3>Your resume, for {job.title} at {job.company}</h3>
        <span className="hint">{accepted.length} of {r.edits.length} edits accepted</span>
      </div>
      <p className="hint" style={{ marginTop: 0 }}>{r.summary} Nothing changes until you accept it.</p>
      {r.edits.length === 0 && <p className="hint">No edits proposed.</p>}
      {r.edits.map((e) => (
        <div key={e.id} className={`edit ${state[e.id] ?? ""}`}>
          <div className="hint" style={{ fontSize: 12 }}>{e.section}</div>
          <span className="del">{e.original}</span>
          <span className="ins">{e.revised}</span>
          <div className="edit-foot">
            <span className="reason">{e.reason}</span>
            <span style={{ display: "flex", gap: 6 }}>
              <button className="btn small accent" onClick={() => setState({ ...state, [e.id]: "accepted" })}>Accept</button>
              <button className="btn small" onClick={() => setState({ ...state, [e.id]: "rejected" })}>Reject</button>
            </span>
          </div>
        </div>
      ))}
      {r.edits.length > 0 && (
        <div className="job-actions" style={{ marginTop: 12 }}>
          <button className="btn small" onClick={() => setState(Object.fromEntries(r.edits.map((e) => [e.id, "accepted"])))}>Accept all</button>
          <button className="btn small primary" disabled={!accepted.length} onClick={download}>Download tailored resume</button>
          <button className="btn small" disabled={!accepted.length} onClick={() => navigator.clipboard.writeText(tailored)}>Copy</button>
        </div>
      )}
    </div>
  );
}

export function FitBlock({ r }: { r: FitReport }) {
  return (
    <div className="card block">
      <div className="result-head">
        <h3>{r.headline}</h3>
        <span className={`label ${labelClass(r.label)}`}>{r.label} · {Math.round(r.score)}</span>
      </div>
      {r.dealbreakerHits.length > 0 && (
        <div className="note" style={{ marginBottom: 10 }}>Crosses your dealbreakers: {r.dealbreakerHits.join(", ")}</div>
      )}
      <div className="cols">
        <div>
          <div className="section-title">Where you're strong</div>
          <ul className="list">{r.strengths.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
        <div>
          <div className="section-title">Gaps to explore</div>
          <ul className="list">{r.gaps.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      </div>
      {r.githubEvidence.length > 0 && (
        <div className="gh-evidence" style={{ marginTop: 12 }}><b>GitHub evidence:</b> {r.githubEvidence.join(" · ")}</div>
      )}
      {r.questionsToAsk.length > 0 && (
        <>
          <div className="section-title" style={{ marginTop: 12 }}>Ask them</div>
          <ul className="list">{r.questionsToAsk.map((x) => <li key={x}>{x}</li>)}</ul>
        </>
      )}
    </div>
  );
}
