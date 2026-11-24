import { useEffect, useState } from 'react';

export interface ItemPassport {
  caseId: string;
  itemIdentified: string;
  verdict: string;
  createdAt: string;
  ownerHandle?: string;
}

const KEY = 'ror.passports.v1';

export async function listPassports(): Promise<ItemPassport[]> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ItemPassport[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function savePassport(passport: ItemPassport): Promise<void> {
  try {
    const all = await listPassports();
    const next = [passport, ...all.filter((p) => p.caseId !== passport.caseId)].slice(0, 50);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or unavailable — non-fatal */
  }
}

export async function transferPassport(caseId: string, newOwnerHandle: string): Promise<void> {
  const all = await listPassports();
  const next = all.map((p) =>
    p.caseId === caseId ? { ...p, ownerHandle: newOwnerHandle } : p
  );
  localStorage.setItem(KEY, JSON.stringify(next));
}

/** Hook variant for reactive reads. */
export function usePassports(): ItemPassport[] {
  const [passports, setPassports] = useState<ItemPassport[]>([]);
  useEffect(() => {
    listPassports().then(setPassports);
  }, []);
  return passports;
}
