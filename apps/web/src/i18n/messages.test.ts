import { describe, it, expect } from 'vitest';
import { messages } from './messages';

type Dict = Record<string, unknown>;

function leaves(obj: Dict, prefix = ''): Array<[string, unknown]> {
  return Object.entries(obj).flatMap(([k, v]) =>
    v !== null && typeof v === 'object' ? leaves(v as Dict, `${prefix}${k}.`) : [[`${prefix}${k}`, v] as [string, unknown]],
  );
}

const ar = messages.ar as unknown as Dict;
const en = messages.en as unknown as Dict;
const arKeys = leaves(ar).map(([k]) => k).sort();
const enKeys = leaves(en).map(([k]) => k).sort();

describe('i18n dictionaries', () => {
  it('have the same keys in Arabic and English (no raw keys shown to users)', () => {
    expect(arKeys.filter((k) => !enKeys.includes(k))).toEqual([]);
    expect(enKeys.filter((k) => !arKeys.includes(k))).toEqual([]);
  });

  it('contain no empty or non-string messages', () => {
    const bad = (d: Dict) => leaves(d).filter(([, v]) => typeof v !== 'string' || v.trim() === '').map(([k]) => k);
    expect(bad(ar)).toEqual([]);
    expect(bad(en)).toEqual([]);
  });
});
