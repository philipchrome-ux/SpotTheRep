// Local decoders for serial / date-code forensics. All heuristics run offline;
// "Verify Code with AI" adds a Gemini cross-check against the scanned item.

export interface DecoderResult {
  valid: boolean;
  lines: { label: string; value: string }[];
  warning: string | null;
}

// --- Louis Vuitton date codes ---

const LV_FACTORIES: Record<string, string> = {
  A0: 'France', A1: 'France', A2: 'France', AA: 'France', AN: 'France', AO: 'France',
  AR: 'France', AS: 'France', BA: 'France', BJ: 'France', CT: 'France', CO: 'France',
  FC: 'France', FL: 'France', FR: 'France', MB: 'France', MI: 'France', NO: 'France',
  RA: 'France', SD: 'France', SF: 'France', SL: 'France', SN: 'France',
  SP: 'France', TH: 'France', VI: 'France', VX: 'France',
  BC: 'Italy', CE: 'Italy', FA: 'Italy', LM: 'Italy', NW: 'Italy', OB: 'Italy',
  RC: 'Italy', TD: 'Italy', TJ: 'Italy', TH2: 'Italy',
  LB: 'USA', EZ: 'USA',
  DK: 'Switzerland', DI: 'Switzerland', KA: 'Switzerland', KI: 'Switzerland',
  LP: 'Germany', OL: 'Germany',
  FC2: 'Spain', GI: 'Spain', LO: 'Spain', UW: 'Spain',
};

export function decodeLvDateCode(codeRaw: string): DecoderResult {
  const code = codeRaw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const lines: { label: string; value: string }[] = [];

  // Pre-1980: no date codes. 1980-2006ish: 2 letters + 4 digits. 2007+: 2 letters + 5 digits.
  const modern = /^([A-Z]{2})(\d{4,6})$/.exec(code);
  if (!modern) {
    return {
      valid: false,
      lines: [{ label: 'Format', value: 'Not recognised as an LV date code' }],
      warning:
        'LV date codes are two letters followed by four digits (1980s-2006) or five digits (2007 onwards), e.g. "SD4165" or "SD2226". Note: since around 2021 LV no longer uses date codes on many lines.',
    };
  }

  const [, factory, digits] = modern;
  const country = LV_FACTORIES[factory] ?? null;

  let when = 'Could not read a valid date from the digits';
  let warning: string | null = null;
  if (digits.length === 4) {
    const yr = digits.slice(2);
    const mo = digits.slice(0, 2);
    const monthNum = parseInt(mo, 10);
    const yearNum = parseInt(yr, 10);
    const year = yearNum >= 80 && yearNum <= 99 ? 1900 + yearNum : yearNum < 7 ? 2000 + yearNum : null;
    if (year && monthNum >= 1 && monthNum <= 12) {
      when = `Month ${monthNum}, ${year}`;
    } else {
      warning = 'The month/year digits are out of range (valid months 01-12).';
    }
  } else if (digits.length === 5) {
    // Last digit is the calendar week (1-9 then 0 for 10th), first four digits give the year
    const yr = parseInt(digits.slice(0, 4), 10);
    const wk = parseInt(digits.slice(4), 10);
    if (yr >= 2007 && yr <= 2025 && wk >= 1 && wk <= 53) {
      when = `Week ${wk}, ${yr}`;
    } else {
      warning = 'Five-digit codes should encode a year from 2007 and a week from 1-53.';
    }
  } else {
    warning = 'Six-digit blocks are unusual for LV - double-check the code against the stamp.';
  }

  lines.push({ label: 'Factory code', value: factory });
  lines.push({
    label: 'Made in',
    value: country ?? `Unknown factory "${factory}" - verify carefully`,
  });
  lines.push({ label: 'Production', value: when });
  if (digits.length === 4) {
    lines.push({ label: 'Era', value: 'Old format (four digits): items from the 1980s to mid-2000s' });
  } else {
    lines.push({ label: 'Era', value: 'New format (five digits): items from 2007 onwards' });
  }

  return {
    valid: !!country && !warning,
    lines,
    warning:
      warning ??
      (country
        ? null
        : `"${factory}" is not a documented LV factory code - treat the item with suspicion unless verified otherwise.`),
  };
}

// --- Chanel serial numbers ---

interface ChanelEra {
  digits: number;
  range: string;
  era: string;
}

const CHANEL_ERAS: ChanelEra[] = [
  { digits: 6, range: '1997-2004', era: 'Six-digit sticker era. White sticker with two black lines; no microchip.' },
  { digits: 7, range: '2004-2008', era: 'Transitional seven-digit serials on the white sticker.' },
  { digits: 8, range: '2008-2021', era: 'Eight-digit serial. White sticker with X/O pattern overlay and holographic shine.' },
  { digits: 8, range: '2021-now', era: 'Microchip era: newer bags carry an embedded NFC microchip instead of the serial sticker. Eight-digit plates persist on hardware-engraved pieces.' },
];

export function decodeChanelSerial(serialRaw: string): DecoderResult {
  const serial = serialRaw.replace(/\D/g, '');
  const lines: { label: string; value: string }[] = [];

  if (serial.length < 6 || serial.length > 8) {
    return {
      valid: false,
      lines: [{ label: 'Format', value: 'Chanel serials are 6, 7 or 8 digits' }],
      warning:
        'Enter the number from the authenticity sticker (no letters). Six digits = 1997-2004, seven = 2004-2008, eight = 2008 onwards. From 2021 many bags use a microchip instead.',
    };
  }

  const era = CHANEL_ERAS.find((e) => e.digits === serial.length)!;
  lines.push({ label: 'Serial length', value: `${serial.length} digits` });
  lines.push({ label: 'Production window', value: era.range });
  lines.push({ label: 'Authentication era', value: era.era });

  return {
    valid: true,
    lines,
    warning: null,
  };
}

// --- Nike / Jordan style-color codes ---

const NIKE_COLOR_SUFFIX: Record<string, string> = {
  '100': 'White base', '101': 'White / multi', '102': 'White / neutral',
  '001': 'Black base', '004': 'Black / dark', '006': 'Black / neutral',
  '200': 'Brown / tan base', '300': 'Green base', '400': 'Blue base',
  '500': 'Red base', '600': 'Red / orange', '601': 'Red / white',
  '700': 'Gold / yellow', '800': 'Grey base', '900': 'Multi / other',
};

export function decodeNikeStyleCode(codeRaw: string): DecoderResult {
  const code = codeRaw.toUpperCase().replace(/\s+/g, '');
  const match = /^([A-Z0-9]{6})-(\d{3})$/.exec(code);
  const lines: { label: string; value: string }[] = [];

  if (!match) {
    return {
      valid: false,
      lines: [{ label: 'Format', value: 'Nike style codes follow XXXXXX-XXX (style-color)' }],
      warning:
        'Example: DD1391-100 is a six-character style code, a dash, then a three-digit colour code. Letters and numbers are both used in the style block.',
    };
  }

  const [, style, color] = match;
  lines.push({ label: 'Style code', value: style });
  lines.push({ label: 'Color code', value: color });
  lines.push({
    label: 'Colourway hint',
    value: NIKE_COLOR_SUFFIX[color] ?? 'Non-standard colour suffix - verify against the tag',
  });
  lines.push({
    label: 'Format check',
    value: 'Valid Nike / Jordan style-color format',
  });

  return { valid: true, lines, warning: null };
}

export function nikeSearchUrl(code: string): string {
  return `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`"${code}" sneaker retail vs fake`)}`;
}

// --- Rolex serial & clasp codes ---

const ROLEX_LETTER_YEARS: Record<string, string> = {
  R: '1987-1988', L: '1988-1989', E: '1990-1991', X: '1991-1992',
  N: '1992-1993', C: '1993-1994', S: '1994-1995', W: '1995-1996',
  T: '1996-1997', U: '1997-1998', A: '1998-1999', P: '2000-2001',
  K: '2001-2002', Y: '2002-2003', F: '2003-2004', D: '2005-2006',
  Z: '2006-2007', M: '2007-2008', V: '2008-2009', G: '2010 (randomised shortly after)',
};

export function decodeRolexSerial(serialRaw: string): DecoderResult {
  const serial = serialRaw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const lines: { label: string; value: string }[] = [];

  if (!/^[A-Z0-9]{4,10}$/.test(serial)) {
    return {
      valid: false,
      lines: [{ label: 'Format', value: 'Rolex serials are 4-10 letters/digits, found engraved on the case' }],
      warning:
        'Pre-2010 serials often start with a letter prefix (e.g. "Z123456"). From around 2010 Rolex moved to fully randomised serials mixing letters and digits with no readable year.',
    };
  }

  const first = serial[0];
  if (/[A-Z]/.test(first) && ROLEX_LETTER_YEARS[first]) {
    lines.push({ label: 'Serial style', value: 'Letter-prefix serial (pre-random era)' });
    lines.push({ label: 'Approximate era', value: ROLEX_LETTER_YEARS[first] });
    lines.push({
      label: 'Where engraved',
      value: 'Between the lugs at 6 o\'clock (remove the bracelet to read) - re-engraved fakes are a common tell',
    });
    return { valid: true, lines, warning: null };
  }

  if (/\d/.test(serial) && /[A-Z]/.test(serial) && serial.length >= 6) {
    lines.push({ label: 'Serial style', value: 'Randomised serial (post-2010)' });
    lines.push({
      label: 'Approximate era',
      value: '2010 or later. Rolex stopped publishing serial-to-year mapping for these; confirm via an authorised dealer or Rolex service centre.',
    });
    return { valid: true, lines, warning: null };
  }

  return {
    valid: false,
    lines: [{ label: 'Serial style', value: 'Could not classify this serial' }],
    warning:
      'Purely numeric serials are typically pre-1987 (six digits or fewer). Mixed letter/digit serials of six or more characters are the post-2010 random style. Anything else deserves a professional watchmaker look.',
  };
}

export type DecoderId = 'lv' | 'chanel' | 'nike' | 'rolex';

export interface DecoderDef {
  id: DecoderId;
  label: string;
  placeholder: string;
  hint: string;
  decode: (code: string) => DecoderResult;
}

export const DECODERS: DecoderDef[] = [
  {
    id: 'lv',
    label: 'Louis Vuitton Date Code',
    placeholder: 'SD2226 or SD4165',
    hint: 'Two letters + four/five digits, stamped on an interior leather tab or pocket.',
    decode: decodeLvDateCode,
  },
  {
    id: 'chanel',
    label: 'Chanel Serial Number',
    placeholder: '12345678',
    hint: 'Six to eight digits from the white authenticity sticker inside the bag.',
    decode: decodeChanelSerial,
  },
  {
    id: 'nike',
    label: 'Nike / Jordan Style Code',
    placeholder: 'DD1391-100',
    hint: 'Six-character style code, dash, three-digit colour code - printed on the size tag.',
    decode: decodeNikeStyleCode,
  },
  {
    id: 'rolex',
    label: 'Rolex Serial',
    placeholder: 'Z123456 or A1B2C3',
    hint: 'Engraved between the lugs (older) or on the rehaut ring (newer).',
    decode: decodeRolexSerial,
  },
];
