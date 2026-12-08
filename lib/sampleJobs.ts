import type { Job } from "./types";

// Fictional listings used when the public job APIs can't be reached (offline
// demos, rate limits). Companies are made up. A few deliberately cross common
// dealbreakers (fintech, crypto, on-site) so "set aside, and why" is visible.

const j = (
  id: string,
  title: string,
  company: string,
  location: string,
  remote: boolean,
  tags: string[],
  description: string,
  salary: string | null = null,
): Job => ({
  id: `sample-${id}`,
  title,
  company,
  location,
  remote,
  url: "#sample",
  source: "Sample",
  tags,
  description,
  postedAt: new Date(Date.now() - Math.random() * 6 * 86_400_000).toISOString(),
  salary,
});

export const SAMPLE_JOBS: Job[] = [
  j("1", "Senior Frontend Engineer", "Northwind Labs", "Remote (EU)", true, ["react", "typescript", "next.js"],
    "Build the editor of a collaborative docs product. React, TypeScript, Next.js, design systems. You will own performance and accessibility. Small team of 6 engineers, hands-on role with mentoring of 2 juniors.", "€75k–€95k"),
  j("2", "Full-Stack Engineer (AI products)", "Lumen AI", "Remote (Worldwide)", true, ["typescript", "python", "llm"],
    "Ship LLM features end to end: prompt design, retrieval (RAG), evals, Node.js/TypeScript APIs and a React front end. Experience with Claude or OpenAI APIs, PostgreSQL, and Docker is a plus.", "$120k–$150k"),
  j("3", "Backend Engineer, Payments", "CoinRail", "London, UK", false, ["go", "fintech", "payments"],
    "Fintech payments platform. Go microservices, Kafka, PostgreSQL. On-site 5 days a week in London. Experience with card networks preferred."),
  j("4", "Machine Learning Engineer", "Sightline Health", "Remote (US)", true, ["python", "pytorch", "ml"],
    "Train and deploy computer vision models for medical imaging. Python, PyTorch, AWS, Docker, MLOps. 3+ years in ML.", "$140k–$170k"),
  j("5", "Junior Web Developer", "Pixel Garden", "Bangalore, India", false, ["javascript", "html", "css"],
    "Entry-level role building marketing sites. HTML, CSS, JavaScript, some React. Mentorship provided. On-site.", "₹6–9 LPA"),
  j("6", "Staff Software Engineer, Platform", "Harbor Cloud", "Remote (Americas)", true, ["kubernetes", "go", "terraform"],
    "Lead the platform team: Kubernetes, Terraform, Go, observability. Set technical direction across 4 teams. 8+ years experience.", "$190k–$230k"),
  j("7", "Smart Contract Engineer", "BlockForge", "Remote", true, ["solidity", "web3", "crypto"],
    "Write and audit Solidity smart contracts for a DeFi protocol. Crypto native team."),
  j("8", "Software Engineer, Developer Tools", "Commitly", "Remote (EU/India)", true, ["typescript", "node.js", "git"],
    "Build developer tooling that integrates with GitHub: CLI tools in Node.js and TypeScript, GitHub Apps, CI/CD integrations. Open-source contributions valued.", "€70k–€90k"),
  j("9", "Data Engineer", "Tidewater Analytics", "Berlin, Germany (hybrid)", false, ["python", "sql", "airflow"],
    "Own data pipelines with Python, SQL, Airflow, dbt and Spark on GCP. Hybrid, 2 days in the Berlin office.", "€65k–€80k"),
  j("10", "Mobile Engineer (React Native)", "Fernweh Travel", "Remote (Europe)", true, ["react native", "typescript", "ios"],
    "Build our travel app with React Native and TypeScript. Ship to iOS and Android. Experience with offline-first apps is a plus."),
  j("11", "Product Engineer", "Quillstack", "Remote (Worldwide)", true, ["react", "postgresql", "rails"],
    "Small product team building a writing tool. Ruby on Rails, React, PostgreSQL. You talk to users and ship weekly.", "$110k–$135k"),
  j("12", "Senior Python Engineer, Trading Systems", "Quantia Capital", "New York, NY", false, ["python", "fintech", "trading"],
    "Low-latency trading infrastructure for a hedge fund. Python and C++. On-site 5 days."),
  j("13", "AI Engineer (Agents)", "Orbital Agents", "Remote (Worldwide)", true, ["python", "llm", "agents"],
    "Build tool-using AI agents with the Claude API: tool design, evals, retrieval, and observability. Python or TypeScript. Open-source work on GitHub is a big plus.", "$130k–$170k"),
  j("14", "Frontend Engineer, Design Systems", "Canvasly", "Remote (EU)", true, ["react", "css", "figma"],
    "Own our component library: React, TypeScript, CSS, Storybook, Figma handoff, accessibility.", "€60k–€80k"),
  j("15", "DevOps Engineer", "Northbeam Logistics", "Pune, India (on-site)", false, ["aws", "docker", "ci/cd"],
    "Manage AWS infrastructure, Docker, Jenkins CI/CD and monitoring. On-site 6 days a week."),
  j("16", "Software Engineering Intern", "Brightpath Edu", "Remote (India)", true, ["javascript", "python", "intern"],
    "6-month internship with a pre-placement offer. Work on our learning platform with JavaScript, React, Python and Django.", "₹40k/month"),
];
