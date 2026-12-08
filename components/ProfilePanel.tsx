"use client";
import { useRef, useState } from "react";
import type { JobMatch, Profile, RemotePref } from "@/lib/types";

// "What I know about you": the agent's memory, fully visible and editable.

export function ProfilePanel({
  profile,
  setProfile,
  onUploadResume,
  onAnalyzeGithub,
  busyGithub,
  saved,
  onRemoveSaved,
  onReset,
}: {
  profile: Profile;
  setProfile: (p: Profile) => void;
  onUploadResume: (file: File) => Promise<void>;
  onAnalyzeGithub: (username: string) => void;
  busyGithub: boolean;
  saved: JobMatch[];
  onRemoveSaved: (id: string) => void;
  onReset: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pasting, setPasting] = useState(false);
  const [paste, setPaste] = useState("");
  const [uploading, setUploading] = useState(false);
  const [gh, setGh] = useState(profile.github?.stats.user.login ?? "");
  const p = profile.prefs;

  const setPrefs = (patch: Partial<Profile["prefs"]>) => setProfile({ ...profile, prefs: { ...p, ...patch } });

  return (
    <aside className="sidebar">
      <div>
        <h2>What I know about you</h2>
        <div className="hint">Saved in this browser. Edit anything; I use it for every match.</div>
      </div>

      <div className="section">
        <div className="section-title">
          Resume
          {profile.resumeText && <button className="btn ghost small" onClick={() => setProfile({ ...profile, resumeText: "" })}>Remove</button>}
        </div>
        {profile.resumeText ? (
          <div className="chip good">✓ {profile.resumeText.split(/\s+/).length} words loaded</div>
        ) : (
          <div className="hint">Start with your resume (PDF or text).</div>
        )}
        <div style={{ display: "flex", gap: 6 }}>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt,.md"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setUploading(true);
              await onUploadResume(f).finally(() => setUploading(false));
              e.target.value = "";
            }}
          />
          <button className="btn small" onClick={() => fileRef.current?.click()} disabled={uploading}>
            {uploading ? <><span className="spinner" />Reading…</> : profile.resumeText ? "Replace file" : "Upload PDF"}
          </button>
          <button className="btn small" onClick={() => setPasting(!pasting)}>Paste text</button>
        </div>
        {pasting && (
          <>
            <textarea rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste your resume here" />
            <button
              className="btn small primary"
              disabled={!paste.trim()}
              onClick={() => {
                setProfile({ ...profile, resumeText: paste.trim() });
                setPaste("");
                setPasting(false);
              }}
            >
              Use this text
            </button>
          </>
        )}
      </div>

      <div className="section">
        <div className="section-title">GitHub <span className="chip good" style={{ textTransform: "none", letterSpacing: 0 }}>new</span></div>
        {profile.github ? (
          <div className="mini-gh">
            <img src={profile.github.stats.user.avatarUrl} alt="" />
            <div style={{ fontSize: 13 }}>
              <b>@{profile.github.stats.user.login}</b>
              <div className="hint">{profile.github.analysis.headline}</div>
            </div>
          </div>
        ) : (
          <div className="hint">Add your GitHub so matches can lean on your real code, not just keywords.</div>
        )}
        <div className="inline-add">
          <input type="text" value={gh} onChange={(e) => setGh(e.target.value)} placeholder="username or profile URL" />
          <button className="btn small primary" disabled={!gh.trim() || busyGithub} onClick={() => onAnalyzeGithub(gh)}>
            {busyGithub ? <span className="spinner" /> : profile.github ? "Refresh" : "Analyze"}
          </button>
        </div>
        {profile.github && (
          <div className="chips">
            {profile.github.analysis.skills.slice(0, 6).map((s) => (
              <span className="chip" key={s.name}>{s.name}</span>
            ))}
          </div>
        )}
      </div>

      <ChipEditor label="Roles you want" items={p.roles} onChange={(roles) => setPrefs({ roles })} placeholder="e.g. Frontend Engineer" />

      <div className="section">
        <div className="section-title">How you want to work</div>
        <div style={{ display: "flex", gap: 6 }}>
          <select value={p.remote} onChange={(e) => setPrefs({ remote: e.target.value as RemotePref })} style={{ flex: 1 }}>
            <option value="any">Any</option>
            <option value="remote">Remote only</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">On-site</option>
          </select>
          <input type="text" value={p.seniority} onChange={(e) => setPrefs({ seniority: e.target.value })} placeholder="Level" style={{ width: 110 }} />
        </div>
      </div>

      <ChipEditor label="Locations" items={p.locations} onChange={(locations) => setPrefs({ locations })} placeholder="e.g. Bangalore, EU" />
      <ChipEditor label="What you want more of" items={p.wants} onChange={(wants) => setPrefs({ wants })} placeholder="e.g. hands-on, AI products" />
      <ChipEditor
        label="Dealbreakers"
        tone="bad"
        items={profile.dealbreakers}
        onChange={(dealbreakers) => setProfile({ ...profile, dealbreakers })}
        placeholder="e.g. fintech, on-site 5 days"
        hint="Roles that cross these are set aside, with the reason shown."
      />

      {saved.length > 0 && (
        <div className="section">
          <div className="section-title">Saved roles</div>
          {saved.map((m) => (
            <div key={m.job.id} className="aside-row" style={{ fontSize: 13 }}>
              <span style={{ textDecoration: "none", color: "var(--ink)" }}>
                {m.job.url.startsWith("http") ? <a href={m.job.url} target="_blank" rel="noreferrer">{m.job.title}</a> : m.job.title} · {m.job.company}
              </span>
              <button className="btn ghost small" onClick={() => onRemoveSaved(m.job.id)}>×</button>
            </div>
          ))}
        </div>
      )}

      <button className="btn ghost small" onClick={onReset} style={{ alignSelf: "flex-start" }}>
        Forget everything
      </button>
    </aside>
  );
}

function ChipEditor({
  label,
  items,
  onChange,
  placeholder,
  tone,
  hint,
}: {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  tone?: "bad";
  hint?: string;
}) {
  const [v, setV] = useState("");
  const add = () => {
    const t = v.trim();
    if (t && !items.some((x) => x.toLowerCase() === t.toLowerCase())) onChange([...items, t]);
    setV("");
  };
  return (
    <div className="section">
      <div className="section-title">{label}</div>
      {items.length > 0 && (
        <div className="chips">
          {items.map((x) => (
            <span className={`chip ${tone ?? ""}`} key={x}>
              {x}
              <button aria-label={`Remove ${x}`} onClick={() => onChange(items.filter((i) => i !== x))}>×</button>
            </span>
          ))}
        </div>
      )}
      <div className="inline-add">
        <input
          type="text"
          value={v}
          placeholder={placeholder}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <button className="btn small" onClick={add} disabled={!v.trim()}>Add</button>
      </div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}
