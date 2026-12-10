import { describe, expect, it } from 'vitest';
import { checkScrapeSanity } from '../../../scripts/lib/sanity-check';

const base = { retailer: 'tenda-atacado', incompleteDepartments: [] as string[] };

describe('checkScrapeSanity', () => {
  it('is ok when the count is stable and nothing is incomplete', () => {
    expect(checkScrapeSanity({ ...base, currentSkuCount: 5000, previousSkuCount: 5000 })).toEqual({ ok: true, warnings: [], failures: [] });
  });

  it('fails when the SKU count drops more than 30% vs the previous run', () => {
    const r = checkScrapeSanity({ ...base, currentSkuCount: 3499, previousSkuCount: 5000 });
    expect(r.ok).toBe(false);
    expect(r.failures).toHaveLength(1);
    expect(r.failures[0]).toContain('tenda-atacado');
  });

  it('tolerates a drop of exactly 30%', () => {
    expect(checkScrapeSanity({ ...base, currentSkuCount: 3500, previousSkuCount: 5000 }).ok).toBe(true);
  });

  it('skips the drop check when there is no previous count (null or 0)', () => {
    expect(checkScrapeSanity({ ...base, currentSkuCount: 0, previousSkuCount: null }).ok).toBe(true);
    expect(checkScrapeSanity({ ...base, currentSkuCount: 10, previousSkuCount: 0 }).ok).toBe(true);
  });

  it('warns per incomplete department without failing the run', () => {
    const r = checkScrapeSanity({ ...base, currentSkuCount: 5000, previousSkuCount: 5000, incompleteDepartments: ['Congelados', 'Carnes'] });
    expect(r.ok).toBe(true);
    expect(r.warnings).toHaveLength(2);
    expect(r.warnings[0]).toContain('Congelados');
  });
});
