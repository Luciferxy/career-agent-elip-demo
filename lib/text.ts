// Small text helpers shared by the job pipeline, GitHub analysis and mock mode.

export function stripHtml(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|h\d|div)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max).replace(/\s+\S*$/, "") + "…";
}

// A compact vocabulary of skills, used to spot skills in free text without an
// LLM (mock mode, pre-filtering, and resume vs GitHub cross-checks).
// Each entry: canonical name -> regex source matched case-insensitively.
export const SKILLS: Record<string, string> = {
  JavaScript: "javascript|(?<![\\w.])js\\b|ecmascript",
  TypeScript: "typescript|\\bts\\b",
  Python: "python",
  Java: "\\bjava\\b(?!script)",
  Kotlin: "kotlin",
  Swift: "\\bswift\\b",
  Go: "\\bgolang\\b|\\bgo\\b(?= (developer|engineer|services|backend))|\\bGo\\b",
  Rust: "\\brust\\b",
  "C++": "c\\+\\+|cpp",
  "C#": "c#|\\.net|dotnet",
  C: "\\bC\\b(?! ?#|\\+)",
  Ruby: "\\bruby\\b",
  Rails: "rails",
  PHP: "\\bphp\\b",
  Scala: "\\bscala\\b",
  Elixir: "elixir",
  Dart: "\\bdart\\b",
  Flutter: "flutter",
  React: "\\breact(\\.js|js)?\\b(?! native)",
  "React Native": "react native",
  "Next.js": "next\\.?js",
  Vue: "\\bvue(\\.js)?\\b",
  Angular: "angular",
  Svelte: "svelte",
  "Node.js": "node(\\.js|js)?\\b",
  Express: "express(\\.js)?\\b",
  NestJS: "nest\\.?js",
  Django: "django",
  Flask: "\\bflask\\b",
  FastAPI: "fastapi",
  Spring: "spring( boot)?",
  GraphQL: "graphql",
  REST: "\\brest(ful)?\\b|rest api",
  gRPC: "grpc",
  HTML: "\\bhtml5?\\b",
  CSS: "\\bcss3?\\b|tailwind|sass|scss",
  Tailwind: "tailwind",
  SQL: "\\bsql\\b",
  PostgreSQL: "postgres(ql)?",
  MySQL: "mysql",
  MongoDB: "mongo(db)?",
  Redis: "redis",
  Kafka: "kafka",
  Elasticsearch: "elastic(search)?",
  AWS: "\\baws\\b|amazon web services|lambda|\\bs3\\b",
  GCP: "\\bgcp\\b|google cloud",
  Azure: "\\bazure\\b",
  Docker: "docker|container",
  Kubernetes: "kubernetes|\\bk8s\\b",
  Terraform: "terraform",
  "CI/CD": "ci/cd|github actions|gitlab ci|jenkins|circleci",
  Linux: "linux|bash|shell scripting",
  "Machine Learning": "machine learning|\\bml\\b|scikit|sklearn|xgboost",
  "Deep Learning": "deep learning|pytorch|tensorflow|keras|neural",
  LLMs: "\\bllms?\\b|large language model|gpt|claude|openai|anthropic|langchain|rag\\b|prompt engineering",
  "Data Engineering": "data engineering|etl|airflow|dbt|spark|data pipeline",
  "Data Analysis": "pandas|numpy|data analysis|jupyter|analytics",
  "Computer Vision": "computer vision|opencv|image processing",
  iOS: "\\bios\\b|swiftui|uikit",
  Android: "android|jetpack compose",
  "Web3": "web3|solidity|ethereum|blockchain|smart contract",
  Testing: "jest|pytest|cypress|playwright|unit test|testing|tdd",
  "System Design": "system design|distributed systems|microservices|scalab",
  Security: "security|oauth|authentication|penetration|owasp",
  Figma: "figma",
  "UI/UX": "ui/ux|user experience|ux design|ui design|design system",
  Git: "\\bgit\\b",
};

const compiled = Object.entries(SKILLS).map(([name, src]) => [name, new RegExp(src, "i")] as const);

export function findSkills(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];
  for (const [name, re] of compiled) if (re.test(text)) found.push(name);
  return found;
}

export function words(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9+#.]{2,}/g) ?? []).filter((w) => !STOP.has(w));
}

const STOP = new Set(
  "the and for with you your are our will from that this have has able work team role job about into who all any can not but they their them what when where which while more most such than then there these those also using use used years year experience strong skills".split(
    " ",
  ),
);

export function uniq<T>(xs: T[]): T[] {
  return Array.from(new Set(xs));
}

export function daysAgo(iso: string | null): number | null {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}
