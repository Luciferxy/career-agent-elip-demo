"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export function TopBar() {
  const path = usePathname();
  const [mode, setMode] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then((d) => setMode(d.mode)).catch(() => {});
  }, []);
  const link = (href: string, label: string) => (
    <Link href={href} className={path === href ? "active" : ""}>
      {label}
    </Link>
  );
  return (
    <header className="topbar">
      <Link href="/" className="brand">
        <span className="logo">career<i>.</i>agent</span>
        <small>demo</small>
      </Link>
      <nav className="nav">
        {link("/", "For candidates")}
        {link("/recruiter", "For recruiters")}
        {link("/about", "How it's built")}
        {mode && (
          <span className={`mode-pill ${mode === "claude" ? "live" : ""}`} title={mode === "claude" ? "Using the Claude API" : "No ANTHROPIC_API_KEY: rule-based mock mode"}>
            {mode === "claude" ? "Claude: live" : "Mock mode"}
          </span>
        )}
      </nav>
    </header>
  );
}
