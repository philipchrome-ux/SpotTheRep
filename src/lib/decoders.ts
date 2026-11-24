export interface DecoderResult {
  validFormat: boolean;
  brand: string;
  summary: string;
  details: string[];
  warning?: string;
}

const LV_FACTORIES: Record<string, string> = {
  FL: 'France or USA',
  SD: 'France or USA',
  MB: 'France',
  MI: 'France',
  VI: 'France',
  AR: 'France',
  DU: 'France',
  TJ: 'France',
  TR: 'France',
  CA: 'Spain',
  LO: 'Spain',
  GI: 'Spain',
  LM: 'Spain',
  BC: 'Italy',
  BO: 'Italy',
  FO: 'Italy',
  MA: 'Italy',
  PL: 'Italy',
  RC: 'Italy',
  SF: 'Italy',
  TD: 'Italy',
  DR: 'Germany',
  LP: 'Germany',
  OL: 'Germany',
  DI: 'Switzerland',
  FA: 'Switzerland',
};

export function decodeItemCode(
  brand: 'nike' | 'lv' | 'chanel' | 'rolex',
  rawInput: string
): DecoderResult {
  const code = rawInput.trim().toUpperCase().replace(/\s+/g, '');

  if (!code) {
    return {
      validFormat: false,
      brand: brand.toUpperCase(),
      summary: 'Enter a code or serial number to check.',
      details: [],
    };
  }

  // 1. NIKE / JORDAN SKU (e.g., DZ5485-612 or 555088-101)
  if (brand === 'nike') {
    const skuRegex = /^[A-Z0-9]{6}-\d{3}$/;
    if (!skuRegex.test(code)) {
      return {
        validFormat: false,
        brand: 'Nike / Air Jordan',
        summary: 'Invalid Nike/Jordan SKU format.',
        details: [
          'Expected 6-character style code + hyphen + 3-digit color code (e.g., DZ5485-612 or 555088-101).',
          'Check the inner size tag and box label—both must match identically.',
        ],
        warning: 'Mismatched box and inner size tag SKUs are a primary indicator of a replica.',
      };
    }

    const [styleCode, colorCode] = code.split('-');
    const isModernStyle = /^[A-Z]{2}\d{4}$/.test(styleCode);

    return {
      validFormat: true,
      brand: 'Nike / Air Jordan',
      summary: `Valid ${isModernStyle ? 'Modern (2020+)' : 'Classic'} SKU Structure`,
      details: [
        `Style Code: ${styleCode}`,
        `Colorway Code: ${colorCode}`,
        'Verify that the production dates on the left/right shoe size tags are within 1–4 weeks of each other.',
      ],
      warning: 'Replica factories frequently copy valid retail SKUs—always run a full photo scan.',
    };
  }

  // 2. LOUIS VUITTON DATE CODE (e.g., FL2149 or SD0230)
  if (brand === 'lv') {
    const lvRegex = /^([A-Z]{2})(\d{4})$/;
    const match = code.match(lvRegex);

    if (!match) {
      return {
        validFormat: false,
        brand: 'Louis Vuitton',
        summary: 'Does not match standard post-1990 LV date code format.',
        details: [
          'Standard 2007–2021 format: 2 factory letters + 4 digits (Week + Year), e.g., FL2149.',
          'Note: Louis Vuitton replaced physical date codes with embedded NFC microchips starting March 2021.',
        ],
        warning: 'A bag claiming to be 2022+ with a stamped date code—or a pre-2021 bag missing one—is a major red flag.',
      };
    }

    const factory = match[1];
    const digits = match[2];
    const first = parseInt(digits[0], 10);
    const second = parseInt(digits[1], 10);
    const third = parseInt(digits[2], 10);
    const fourth = parseInt(digits[3], 10);

    const week = parseInt(`${first}${third}`, 10);
    const year = 2000 + parseInt(`${second}${fourth}`, 10);
    const country = LV_FACTORIES[factory] || 'Unrecognized / Rare Factory Code';

    if (week < 1 || week > 53 || year > 2021) {
      return {
        validFormat: false,
        brand: 'Louis Vuitton',
        summary: 'Invalid production week or post-2021 date detected.',
        details: [
          `Decoded Week: ${week} (Must be 01–53)`,
          `Decoded Year: ${year} (Physical codes ended in early 2021)`,
        ],
        warning: 'Impossible week numbers (e.g., week 65) or years after 2021 strongly indicate a counterfeit stamp.',
      };
    }

    return {
      validFormat: true,
      brand: 'Louis Vuitton',
      summary: `Made in ${country} — Week ${week} of ${year}`,
      details: [
        `Factory Code: ${factory} (${country})`,
        `Production Window: Week ${week}, ${year}`,
        'Confirm that the "Made in [Country]" heat stamp matches the factory code origin above.',
      ],
    };
  }

  // 3. CHANEL SERIAL NUMBER (6 to 8 digits, or post-2021 8-char alphanumeric microchip plaque)
  if (brand === 'chanel') {
    const cleanDigits = code.replace(/[^0-9]/g, '');
    const microchipRegex = /^[A-Z0-9]{8}$/;

    if (cleanDigits.length === 8 && /^\d{8}$/.test(code)) {
      const prefix = parseInt(code.substring(0, 2), 10);
      let era = '2005–2021';
      if (prefix >= 30) era = '2020–2021 (Final sticker series)';
      else if (prefix >= 25) era = '2018–2019';
      else if (prefix >= 20) era = '2014–2017';
      else if (prefix >= 15) era = '2011–2013';
      else if (prefix >= 10) era = '2005–2010';

      return {
        validFormat: true,
        brand: 'Chanel',
        summary: `Valid 8-Digit Serial Format (${era})`,
        details: [
          `Serial Length: 8 digits (Series ${prefix}xxxxxx)`,
          'Zeros must have a diagonal strikethrough line, and "1"s must have serifs (feet) on the sticker.',
        ],
        warning: 'Serial number 10218184 is the single most common fake Chanel serial number—avoid immediately if it matches.',
      };
    }

    if (microchipRegex.test(code) && /[A-Z]/.test(code) && /\d/.test(code)) {
      return {
        validFormat: true,
        brand: 'Chanel',
        summary: 'Valid Post-April 2021 Metal Microchip Plaque Format',
        details: [
          '8-character mixed alphanumeric format introduced when Chanel retired authenticity cards.',
          'Engraving should be crisp inside a small metal plaque stitched into the interior lining.',
        ],
      };
    }

    return {
      validFormat: false,
      brand: 'Chanel',
      summary: 'Unrecognized Chanel Serial Format',
      details: [
        'Chanel never produced 9-digit or 10-digit serial stickers.',
        'Pre-2021 bags use 7 or 8 digits; April 2021+ bags use an 8-character alphanumeric metal plaque.',
      ],
    };
  }

  // 4. ROLEX SERIAL FORMAT
  if (brand === 'rolex') {
    const isRandom8 = /^[A-Z0-9]{8}$/.test(code) && /[A-Z]/.test(code) && /\d/.test(code);
    const isLetterPlus6 = /^[A-Z]\d{6}$/.test(code);

    if (isRandom8) {
      return {
        validFormat: true,
        brand: 'Rolex',
        summary: 'Valid Modern Random Serial Format (Mid-2010 to Present)',
        details: [
          '8-character mixed alphanumeric serial engraved on the inner rehaut at 6 o’clock.',
          'Must match the serial printed on the Rolex warranty card.',
        ],
      };
    }

    if (isLetterPlus6) {
      return {
        validFormat: true,
        brand: 'Rolex',
        summary: 'Valid Era Serial Format (1987–Mid-2010)',
        details: [
          `Prefix Letter "${code[0]}" + 6 digits matches pre-2010 Rolex serial convention.`,
          'Pre-2005 models have the serial engraved between the lugs at 6 o’clock rather than the rehaut.',
        ],
      };
    }

    return {
      validFormat: false,
      brand: 'Rolex',
      summary: 'Invalid Rolex Serial Length or Structure',
      details: [
        'Modern Rolex watches (2010+) use an 8-character random alphanumeric serial.',
        '1987–2010 models use 1 letter followed by 6 digits.',
      ],
    };
  }

  return {
    validFormat: false,
    brand,
    summary: 'Unsupported format.',
    details: [],
  };
}
