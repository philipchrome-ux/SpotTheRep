export type ScanLevelId = 'quick' | 'standard' | 'deep';
export type EngineId = 'ror-flash' | 'ror-forensic' | 'claude' | 'dual';

export interface ScanLevel {
  id: ScanLevelId;
  label: string;
  detail: string;
  approxSeconds: number;
  /** Gemini model used for this level (browser-side client currently). */
  model: string;
}

export interface EngineOption {
  id: EngineId;
  label: string;
  detail: string;
  icon: 'zap' | 'scan' | 'bot' | 'layers';
}

export const SCAN_LEVELS: ScanLevel[] = [
  {
    id: 'quick',
    label: 'Quick Triage',
    detail: 'Fast first look — great for a quick pre-bid check.',
    approxSeconds: 2,
    model: 'gemini-3.5-flash-lite',
  },
  {
    id: 'standard',
    label: 'Standard Forensic',
    detail: 'Balanced depth for most listings.',
    approxSeconds: 5,
    model: 'gemini-3.8-flash',
  },
  {
    id: 'deep',
    label: 'Deep Master Audit',
    detail: 'Maximum scrutiny for grails and big-ticket buys.',
    approxSeconds: 10,
    model: 'gemini-3.8-flash',
  },
];

export const ENGINES: EngineOption[] = [
  {
    id: 'ror-flash',
    label: 'SpotTheRep Flash',
    detail: 'Fastest default — tuned for speed',
    icon: 'zap',
  },
  {
    id: 'ror-forensic',
    label: 'SpotTheRep Forensic',
    detail: 'Deeper, stricter forensic pass',
    icon: 'scan',
  },
  {
    id: 'claude',
    label: 'Claude Specialist',
    detail: 'Second opinion engine',
    icon: 'bot',
  },
  {
    id: 'dual',
    label: 'Dual-AI Consensus',
    detail: 'Two engines, cross-checked verdict',
    icon: 'layers',
  },
];

export function scanLevelById(id: ScanLevelId): ScanLevel {
  return SCAN_LEVELS.find((l) => l.id === id) ?? SCAN_LEVELS[1];
}
