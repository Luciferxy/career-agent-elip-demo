"use client";
import { emptyProfile, type Profile, type ProfileUpdate } from "./types";

// Browser-side helpers: API calls and the profile "memory" kept in localStorage.

export async function api<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({ ok: false, error: `Server returned ${res.status}` }));
  if (!json.ok) throw new Error(json.error || "Something went wrong.");
  return json.data as T;
}

const KEY = "career-agent.profile.v1";

export function loadProfile(): Profile {
  if (typeof window === "undefined") return emptyProfile();
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...emptyProfile(), ...JSON.parse(raw) } : emptyProfile();
  } catch {
    return emptyProfile();
  }
}

export function saveProfile(p: Profile) {
  localStorage.setItem(KEY, JSON.stringify(p));
}

const addUnique = (list: string[], items: string[]) => {
  const lower = new Set(list.map((x) => x.toLowerCase()));
  return [...list, ...items.filter((x) => x && !lower.has(x.toLowerCase()))];
};

export function applyUpdate(p: Profile, u: ProfileUpdate): Profile {
  const remove = new Set(u.removeDealbreakers.map((d) => d.toLowerCase()));
  return {
    ...p,
    name: u.name ?? p.name,
    prefs: {
      roles: addUnique(p.prefs.roles, u.addRoles),
      locations: addUnique(p.prefs.locations, u.addLocations),
      remote: u.remote ?? p.prefs.remote,
      seniority: u.seniority ?? p.prefs.seniority,
      salaryMin: u.salaryMin ?? p.prefs.salaryMin,
      wants: addUnique(p.prefs.wants, u.addWants),
    },
    dealbreakers: addUnique(p.dealbreakers, u.addDealbreakers).filter((d) => !remove.has(d.toLowerCase())),
  };
}
