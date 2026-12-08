// "How it's built": the reverse-engineering map shown in the interview.

const ROWS: [string, string, string][] = [
  ["Learns: resume + a conversation", "Resume upload (PDF/text) and a chat that turns what you say into saved preferences and dealbreakers, all editable in the left panel.", "app/page.tsx, /api/resume, /api/chat"],
  ["Remembers preferences across visits", "Profile, chat and saved roles persist in the browser (localStorage).", "lib/client.ts"],
  ["Looks: reads new roles with you in mind", "Pulls live listings from Remotive and Arbeitnow (free public APIs), with fictional sample jobs as an offline fallback.", "lib/jobs.ts"],
  ["Filters: dealbreakers count", "A deterministic pass sets aside roles that cross a dealbreaker or work mode, then the model judges the rest. Every set-aside role shows its reason.", "lib/agent.ts (prefilter, rankJobs)"],
  ["Explains: why this role, why you", "Each match gets strong fit / fit / stretch, a score, reasons, and what still needs checking.", "components/ResultBlocks.tsx"],
  ["A few, some days none", "Only the top few are shown; an empty result is presented as a normal outcome.", "lib/agent.ts"],
  ["Tailors: every edit, shown", "Proposed resume edits as a diff you accept or reject one by one; download the tailored copy.", "/api/tailor, TailorBlock"],
  ["Quick actions: Find jobs, Tailor my resume, Check my fit", "Composer modes under the chat box, plus a paste-a-job fit report with questions to ask.", "app/page.tsx, /api/fit"],
  ["For companies: shortlist with reasons", "Describe a role, add candidates, get a ranked shortlist with reasons and open questions. Intro requests wait for the candidate's yes.", "app/recruiter/page.tsx, /api/shortlist"],
  ["Fairness", "Prompts forbid using protected attributes; the recruiter view only uses job-relevant evidence.", "lib/agent.ts"],
];

const NEW: [string, string][] = [
  ["GitHub profile analysis", "Profile, top repos (ranked by stars, forks, recency), language bytes per repo, READMEs, topics, 90-day activity (commits, PRs, reviews, active days, outside contributions), all-time PR totals, and the yearly contribution calendar when GITHUB_TOKEN is set."],
  ["Skills with evidence", "The model turns the raw data into skills graded expert / strong / working / familiar, each citing the repos that prove it, plus seniority signal, strengths, work style and suggested roles."],
  ["Resume vs GitHub cross-check", "Confirmed claims, claims with no public evidence (phrased neutrally, since work is often private), and GitHub strengths the resume undersells."],
  ["Better job matching", "GitHub-proven skills feed the relevance pre-filter, the search terms, and the model's judgement, and each match shows the GitHub evidence behind it."],
  ["Better tailoring", "Resume edits may cite real projects from GitHub, never invented ones."],
  ["Recruiter shortlist from GitHub", "Rank candidates for a role straight from their public work, with an expandable full profile per person."],
];

export default function About() {
  return (
    <div className="page about">
      <div>
        <h1>How it&apos;s built</h1>
        <p className="hint">
          I studied Elip&apos;s public pages (home, FAQ, the sign-in screens and the public description of its MCP tools), mapped each product behaviour, and rebuilt it with original code. Nothing here is copied from Elip&apos;s code or assets. Then I added the GitHub layer.
        </p>
      </div>
      <div className="card">
        <h3 style={{ marginBottom: 8 }}>Elip behaviour → this rebuild</h3>
        <table>
          <thead><tr><th>Behaviour</th><th>How it works here</th><th>Where</th></tr></thead>
          <tbody>{ROWS.map(([a, b, c]) => <tr key={a}><td><b>{a}</b></td><td>{b}</td><td><code>{c}</code></td></tr>)}</tbody>
        </table>
      </div>
      <div className="card">
        <h3 style={{ marginBottom: 8 }}>New: GitHub candidate insights</h3>
        <table>
          <tbody>{NEW.map(([a, b]) => <tr key={a}><td><b>{a}</b></td><td>{b}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="card">
        <h3 style={{ marginBottom: 8 }}>Stack</h3>
        <p style={{ margin: 0 }}>
          Next.js (App Router) and TypeScript. Any LLM served by NVIDIA NIM (hosted at build.nvidia.com or self-hosted), called through NIM's OpenAI-compatible API. Each AI step asks for JSON that matches a Zod schema, using NIM's <code>guided_json</code> constrained decoding where the model supports it, then validates and retries once if needed, so the UI always gets typed data. Without an API key the app runs in mock mode with rule-based stand-ins for each step. GitHub REST + GraphQL APIs, Remotive and Arbeitnow job APIs.
        </p>
      </div>
    </div>
  );
}
