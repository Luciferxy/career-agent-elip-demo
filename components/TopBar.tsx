"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export function TopBar() {
  const path = usePathname();
  const [mode, setMode] = useState<string | null>(null);
  const [model, setModel] = useState("");
  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then((d) => {
        setMode(d.mode);
        setModel(d.model ?? "");
      }).catch(() => {});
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
          <span className={`mode-pill ${mode === "ai" ? "live" : ""}`} title={mode === "ai" ? `NVIDIA NIM: ${model}` : "No NVIDIA_API_KEY / NIM_MODEL: rule-based mock mode"}>
            {mode === "ai" ? `NIM: ${model}` : "Mock mode"}
          </span>
        )}
      </nav>
    </header>
  );
}
