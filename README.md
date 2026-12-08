# career.agent — interview demo

An independent rebuild of the product flow of [Elip](https://tryelip.ai) (an AI career agent), written from scratch for an interview exercise, **plus a new feature: GitHub candidate insights**. Not affiliated with Elip; no Elip code or assets are used.

## What it does

**For candidates** (`/`)
- **Learns:** upload a resume (PDF or text) and chat about what you want next. The agent turns the conversation into saved preferences: target roles, level, locations, work mode, salary floor, what you want more of, and **dealbreakers**. Everything is visible and editable in the left panel and remembered in the browser.
- **Looks:** reads live listings from [Remotive](https://remotive.com) and [Arbeitnow](https://www.arbeitnow.com) (free public APIs; fictional sample jobs if they're unreachable).
- **Filters:** roles that cross a dealbreaker, your work mode or your level are set aside, and each one shows why.
- **Explains:** a few matches, each labelled *strong fit / fit / stretch* with a score, why it fits, and what still needs checking. Some days, none.
- **Tailors:** proposes resume edits for a role as a diff; accept or reject each one, then download the tailored copy.
- **Quick actions:** Find jobs · Tailor my resume · Check my fit (paste a job description) · Analyze GitHub.

**For recruiters** (`/recruiter`)
- Describe a role, add candidates' GitHub usernames, and get a ranked shortlist: a reason for each person, questions still worth asking, and the full GitHub profile on demand. "Request intro" waits for the candidate's yes.

**New: GitHub candidate insights**
- Pulls the public profile, original repos (ranked by stars, forks and recency), language bytes per repo, READMEs, topics, 90-day activity (commits, PRs, reviews, active days, contributions to other people's repos), all-time PR totals, and the yearly contribution calendar (with `GITHUB_TOKEN`).
- The model turns that into **skills with evidence** (expert/strong/working/familiar, each citing repos), a seniority signal, strengths, work style, suggested roles and search keywords.
- **Resume vs GitHub cross-check:** claims GitHub confirms, claims with no public evidence (phrased neutrally, since work is often private), and strengths the resume undersells.
- Feeds everything else: search terms, the relevance pre-filter, match explanations ("GitHub evidence: agent-kit"), fit checks, resume tailoring and the recruiter shortlist.

See `/about` in the running app for the full behaviour-by-behaviour map.

## Run it

```bash
npm install
cp .env.example .env.local   # add NVIDIA_API_KEY, NIM_MODEL (and optionally GITHUB_TOKEN)
npm run dev                  # http://localhost:3000
```

- **AI: NVIDIA NIM.** Get a key at [build.nvidia.com](https://build.nvidia.com) (open any model, "Get API Key"), and set `NVIDIA_API_KEY` and `NIM_MODEL` to the model id shown there (for example `meta/llama-3.3-70b-instruct`). For a self-hosted NIM container, also set `NIM_BASE_URL` (e.g. `http://localhost:8000/v1`).
- Each AI step is one chat-completions call that must return JSON matching a Zod schema. The schema is sent in the prompt and as NIM's `guided_json` (constrained decoding); models that reject `guided_json` are retried without it automatically, and an invalid answer gets one corrective retry. Instruction-tuned models of ~70B parameters or larger give the best results. For reasoning models that think out loud (e.g. DeepSeek-R1), raise `NIM_MAX_TOKENS` to 8192 or more; `<think>` blocks are stripped automatically.
- **Without `NVIDIA_API_KEY` / `NIM_MODEL`** the app runs in **mock mode**: every AI step has a rule-based stand-in, so the whole flow works offline. The top bar shows which mode is on.
- **`GITHUB_TOKEN`** (a fine-grained token with no scopes is enough) raises GitHub's limit from 60 to 5,000 requests an hour and adds the contribution calendar. Analyzing one person takes about 15 requests.

## How it's organised

| Path | What |
|---|---|
| `app/page.tsx` | Candidate chat, composer modes, result cards |
| `app/recruiter/page.tsx` | Recruiter shortlist |
| `app/about/page.tsx` | Reverse-engineering map |
| `app/api/*` | `chat`, `jobs`, `fit`, `tailor`, `github`, `shortlist`, `resume` (PDF → text), `status` |
| `lib/agent.ts` | The agent: prompts + schemas for each step, dealbreaker/seniority pre-filter |
| `lib/github.ts` | GitHub REST/GraphQL fetching and statistics |
| `lib/jobs.ts` | Job board clients, dedupe, sample fallback |
| `lib/mock.ts` | Rule-based fallbacks used without an API key |
| `lib/llm.ts` | NVIDIA NIM client: JSON-schema prompting, `guided_json`, validation and retry |

Data stays in the browser (localStorage); the server is stateless.

## Ideas for next steps
- Daily digest: a scheduled job that runs the search each morning and emails a few matches.
- Persist profiles server-side with accounts and a "hide my profile from employer X" setting.
- Two-sided intros: candidate inbox for recruiter intro requests.
- Score GitHub code quality more deeply (tests, CI, commit hygiene) from repo contents.
