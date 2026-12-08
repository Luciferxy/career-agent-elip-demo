"use client";
import { useEffect, useRef, useState } from "react";
import { ProfilePanel } from "@/components/ProfilePanel";
import { FitBlock, MatchesBlock, TailorBlock } from "@/components/ResultBlocks";
import { GithubInsightsCard } from "@/components/GithubInsightsCard";
import { api, applyUpdate, loadProfile, saveProfile } from "@/lib/client";
import {
  emptyProfile,
  type ChatResponse,
  type ChatTurn,
  type FitReport,
  type GithubInsights,
  type Job,
  type JobMatch,
  type JobSearchResult,
  type Profile,
  type TailorResult,
} from "@/lib/types";

type Item =
  | { id: string; kind: "text"; role: "user" | "assistant"; text: string }
  | { id: string; kind: "error"; text: string }
  | { id: string; kind: "loading"; text: string }
  | { id: string; kind: "matches"; data: JobSearchResult }
  | { id: string; kind: "fit"; data: FitReport }
  | { id: string; kind: "tailor"; job: Job; data: TailorResult; resume: string }
  | { id: string; kind: "github"; data: GithubInsights };

type Mode = "chat" | "jobs" | "fit" | "tailor" | "github";

const MODE_HINT: Record<Mode, string> = {
  chat: "",
  jobs: "Search: type a job title or keywords, or send empty to use your profile.",
  fit: "Check my fit: paste a job description.",
  tailor: "Tailor my resume: paste the job description to tailor for.",
  github: "Analyze GitHub: enter a username or profile URL.",
};
const PLACEHOLDER: Record<Mode, string> = {
  chat: "Tell me what you want next…",
  jobs: "e.g. frontend engineer, AI engineer",
  fit: "Paste the job description here",
  tailor: "Paste the job description here",
  github: "e.g. torvalds or https://github.com/torvalds",
};

const uid = () => Math.random().toString(36).slice(2, 10);
const ITEMS_KEY = "career-agent.chat.v1";
const SAVED_KEY = "career-agent.saved.v1";

export default function CandidatePage() {
  const [profile, setProfileState] = useState<Profile>(emptyProfile());
  const [items, setItems] = useState<Item[]>([]);
  const [saved, setSaved] = useState<JobMatch[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<Mode>("chat");
  const [busy, setBusy] = useState(false);
  const [busyGithub, setBusyGithub] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;

  useEffect(() => {
    setProfileState(loadProfile());
    try {
      setItems((JSON.parse(localStorage.getItem(ITEMS_KEY) || "[]") as Item[]).filter((i) => i.kind !== "loading"));
      setSaved(JSON.parse(localStorage.getItem(SAVED_KEY) || "[]"));
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(ITEMS_KEY, JSON.stringify(items.filter((i) => i.kind !== "loading").slice(-40)));
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items, loaded]);
  useEffect(() => {
    if (loaded) localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
  }, [saved, loaded]);

  const setProfile = (p: Profile) => {
    profileRef.current = p;
    setProfileState(p);
    saveProfile(p);
  };

  const push = (it: Item) => setItems((xs) => [...xs, it]);
  const replace = (id: string, it: Item | null) =>
    setItems((xs) => (it ? xs.map((x) => (x.id === id ? it : x)) : xs.filter((x) => x.id !== id)));

  /** Run a step with a loading line that is replaced by its result or an error. */
  async function step<T>(label: string, run: () => Promise<T>, render: (data: T) => Item | null) {
    const id = uid();
    push({ id, kind: "loading", text: label });
    try {
      const data = await run();
      replace(id, render(data));
      return data;
    } catch (e) {
      replace(id, { id, kind: "error", text: (e as Error).message });
      return null;
    }
  }

  const findJobs = (query?: string) =>
    step(
      query ? `Reading new roles for “${query}”…` : "Reading new roles with you in mind…",
      () => api<JobSearchResult>("/api/jobs", { profile: profileRef.current, query }),
      (data) => ({ id: uid(), kind: "matches", data }),
    );

  const analyzeGithub = async (username: string) => {
    setBusyGithub(true);
    const g = await step(
      `Reading github.com/${username.replace(/^.*github\.com\//, "")}: repos, languages, activity…`,
      () => api<GithubInsights>("/api/github", { username, resumeText: profileRef.current.resumeText }),
      (data) => ({ id: uid(), kind: "github", data }),
    );
    setBusyGithub(false);
    if (g) {
      const p = profileRef.current;
      const roles = p.prefs.roles.length ? p.prefs.roles : g.analysis.suggestedRoles.slice(0, 2);
      setProfile({ ...p, github: g, prefs: { ...p.prefs, roles } });
      push({
        id: uid(),
        kind: "text",
        role: "assistant",
        text: `I've added your GitHub to what I know about you. I'll use ${g.analysis.skills
          .slice(0, 3)
          .map((s) => s.name)
          .join(", ")} as proven skills when matching${p.prefs.roles.length ? "" : `, and I've started your target roles with ${roles.join(" and ")} (edit them on the left)`}. Want me to find jobs now?`,
      });
    }
  };

  const tailor = (job: Job) => {
    if (!profileRef.current.resumeText) {
      push({ id: uid(), kind: "error", text: "Upload or paste your resume first (left panel), then try again." });
      return;
    }
    const resume = profileRef.current.resumeText;
    step(
      `Tailoring your resume for ${job.title} at ${job.company}…`,
      () => api<TailorResult>("/api/tailor", { profile: profileRef.current, job }),
      (data) => ({ id: uid(), kind: "tailor", job, data, resume }),
    );
  };

  const checkFit = (jobText: string) =>
    step(
      "Checking your fit…",
      () => api<FitReport>("/api/fit", { profile: profileRef.current, jobText }),
      (data) => ({ id: uid(), kind: "fit", data }),
    );

  async function chat(text: string) {
    const history: ChatTurn[] = items
      .filter((i): i is Extract<Item, { kind: "text" }> => i.kind === "text")
      .map((i) => ({ role: i.role, content: i.text }));
    const res = await step(
      "…",
      () => api<ChatResponse>("/api/chat", { history, message: text, profile: profileRef.current }),
      (r) => ({ id: uid(), kind: "text", role: "assistant", text: r.reply }),
    );
    if (!res) return;
    setProfile(applyUpdate(profileRef.current, res.update));
    if (res.action === "find_jobs") await findJobs();
    else if (res.action === "analyze_github" && res.githubUsername) await analyzeGithub(res.githubUsername);
    else if (res.action === "check_fit" && text.length > 300) await checkFit(text);
    else if (res.action === "check_fit") setMode("fit");
    else if (res.action === "tailor_resume") setMode("tailor");
  }

  async function send() {
    const text = input.trim();
    if (busy || (!text && mode !== "jobs")) return;
    setBusy(true);
    setInput("");
    const m = mode;
    setMode("chat");
    try {
      if (m === "jobs") {
        push({ id: uid(), kind: "text", role: "user", text: text ? `Find jobs: ${text}` : "Find jobs for me" });
        await findJobs(text || undefined);
      } else if (m === "fit") {
        push({ id: uid(), kind: "text", role: "user", text: `Check my fit for:\n${text.slice(0, 280)}${text.length > 280 ? "…" : ""}` });
        await checkFit(text);
      } else if (m === "tailor") {
        push({ id: uid(), kind: "text", role: "user", text: `Tailor my resume for:\n${text.slice(0, 280)}${text.length > 280 ? "…" : ""}` });
        const firstLine = text.split("\n").find((l) => l.trim())?.trim().slice(0, 80) ?? "this role";
        tailor({ id: uid(), title: firstLine, company: "the pasted job", location: "", remote: false, url: "", source: "Sample", tags: [], description: text, postedAt: null, salary: null });
      } else if (m === "github") {
        push({ id: uid(), kind: "text", role: "user", text: `My GitHub: ${text}` });
        await analyzeGithub(text);
      } else {
        push({ id: uid(), kind: "text", role: "user", text });
        await chat(text);
      }
    } finally {
      setBusy(false);
    }
  }

  async function uploadResume(file: File) {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/resume", { method: "POST", body: fd });
    const json = await res.json();
    if (!json.ok) {
      push({ id: uid(), kind: "error", text: json.error });
      return;
    }
    setProfile({ ...profileRef.current, resumeText: json.data.text });
    push({ id: uid(), kind: "text", role: "assistant", text: `Read your resume (${file.name}). What do you want next, and what would you never take?` });
  }

  const savedIds = new Set(saved.map((s) => s.job.id));
  const empty = items.length === 0;

  return (
    <div className="layout">
      <ProfilePanel
        profile={profile}
        setProfile={setProfile}
        onUploadResume={uploadResume}
        onAnalyzeGithub={(u) => analyzeGithub(u)}
        busyGithub={busyGithub}
        saved={saved}
        onRemoveSaved={(id) => setSaved(saved.filter((s) => s.job.id !== id))}
        onReset={() => {
          if (!confirm("Forget your resume, preferences, GitHub and chat?")) return;
          setProfile(emptyProfile());
          setItems([]);
          setSaved([]);
        }}
      />
      <main className="main">
        <div className="stream">
          <div className="stream-inner">
            {empty && (
              <div className="hero">
                <h1>What are we looking for today?</h1>
                <p>
                  Tell me what you want next and what you&apos;d never take. I&apos;ll read new roles with that in mind, set aside the ones that cross a line, and explain every match. Add your GitHub and I&apos;ll match on the code you&apos;ve actually shipped.
                </p>
              </div>
            )}
            {items.map((it) => (
              <Render key={it.id} it={it} onTailor={tailor} saved={savedIds} onSave={(m) => setSaved([...saved, m])} />
            ))}
            <div ref={endRef} />
          </div>
        </div>
        <div className="composer">
          <div className="composer-inner">
            {mode !== "chat" && <div className="mode-hint">{MODE_HINT[mode]} <button className="btn ghost small" onClick={() => setMode("chat")}>cancel</button></div>}
            <div className="composer-box">
              <textarea
                value={input}
                placeholder={PLACEHOLDER[mode]}
                rows={mode === "fit" || mode === "tailor" ? 5 : 1}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && mode !== "fit" && mode !== "tailor") {
                    e.preventDefault();
                    send();
                  }
                }}
              />
              <div className="composer-row">
                <div className="actions">
                  <Action on={mode === "jobs"} onClick={() => setMode(mode === "jobs" ? "chat" : "jobs")}>⌕ Find jobs</Action>
                  <Action on={mode === "tailor"} onClick={() => setMode(mode === "tailor" ? "chat" : "tailor")}>✎ Tailor my resume</Action>
                  <Action on={mode === "fit"} onClick={() => setMode(mode === "fit" ? "chat" : "fit")}>◎ Check my fit</Action>
                  <Action on={mode === "github"} onClick={() => setMode(mode === "github" ? "chat" : "github")}>⌥ Analyze GitHub</Action>
                </div>
                <button className="send" onClick={send} disabled={busy || (!input.trim() && mode !== "jobs")} aria-label="Send">
                  {busy ? <span className="spinner" style={{ margin: 0, borderTopColor: "#fff" }} /> : "↑"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function Action({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button className={`action ${on ? "on" : ""}`} onClick={onClick}>
      {children}
    </button>
  );
}

function Render({
  it,
  onTailor,
  onSave,
  saved,
}: {
  it: Item;
  onTailor: (j: Job) => void;
  onSave: (m: JobMatch) => void;
  saved: Set<string>;
}) {
  switch (it.kind) {
    case "text":
      return <div className={`msg ${it.role}`}>{it.text}</div>;
    case "error":
      return <div className="msg error">{it.text}</div>;
    case "loading":
      return (
        <div className="msg assistant typing">
          <span className="spinner" />
          {it.text}
        </div>
      );
    case "matches":
      return <MatchesBlock r={it.data} onTailor={onTailor} onSave={onSave} saved={saved} />;
    case "fit":
      return <FitBlock r={it.data} />;
    case "tailor":
      return <TailorBlock job={it.job} r={it.data} baseResume={it.resume} />;
    case "github":
      return <GithubInsightsCard g={it.data} />;
  }
}
