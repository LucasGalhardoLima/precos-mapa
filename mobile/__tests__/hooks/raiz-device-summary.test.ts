// Raiz loading (prancha 5a/5b): what the device can show before the network.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));

import { roundStart, raizFromDevice, onboardingItemName } from '@/lib/raiz';
import { trackedItemName } from '@/lib/tracked-summary';
import type { TrackedRow } from '@/hooks/use-tracked-summary';

// 03:00 in Matão (BRT, UTC−3) is 06:00 UTC.
const at = (iso: string) => Date.parse(iso);

function row(itemName: string): TrackedRow {
  return { key: itemName, itemName, productId: 'p', name: itemName, size: null, hasPriceToday: true, priceLabel: 'R$ 1,00', winnerStoreName: 'Tenda' };
}

describe('roundStart — the 03:00 round in Matão', () => {
  it('after 03:00 BRT the round is today\'s', () => {
    expect(roundStart(at('2026-12-16T12:00:00Z'))).toBe(at('2026-12-16T06:00:00Z'));
  });

  it('before 03:00 BRT the round is still yesterday\'s', () => {
    // 02:30 BRT on the 16th
    expect(roundStart(at('2026-12-16T05:30:00Z'))).toBe(at('2026-12-15T06:00:00Z'));
  });

  it('late evening BRT (already the next UTC day) still belongs to that BRT day\'s round', () => {
    // 22:00 BRT on the 16th = 01:00 UTC on the 17th
    expect(roundStart(at('2026-12-17T01:00:00Z'))).toBe(at('2026-12-16T06:00:00Z'));
  });

  it('exactly 03:00 BRT starts the new round', () => {
    expect(roundStart(at('2026-12-16T06:00:00Z'))).toBe(at('2026-12-16T06:00:00Z'));
  });
});

describe('raizFromDevice', () => {
  const now = at('2026-12-16T12:00:00Z');

  it('a summary saved in this round opens directly, no skeleton (5b)', () => {
    const saved = { data: [row('Arroz · 5 kg')], timestamp: at('2026-12-16T07:00:00Z') };
    expect(raizFromDevice(saved, null, now).rows).toEqual(saved.data);
  });

  it('a summary from the previous round only lends its names to the skeleton (5a)', () => {
    const saved = { data: [row('Arroz · 5 kg'), row('Feijão · 1 kg')], timestamp: at('2026-12-16T05:59:00Z') };
    expect(raizFromDevice(saved, null, now)).toEqual({ rows: null, names: ['Arroz · 5 kg', 'Feijão · 1 kg'] });
  });

  it('with nothing saved yet, the onboarding choices name the items', () => {
    const items = [
      { label: 'Feijão', size: '1 kg', product: null },
      { label: 'Arroz', size: '5 kg', product: { id: 'p1', name: 'Arroz Tio João Tipo 1 5kg', ean: '1', imageUrl: null, size: '5 kg' } },
    ];
    expect(raizFromDevice(null, items, now)).toEqual({ rows: null, names: ['Feijão · 1 kg', 'Arroz Tio João Tipo 1 · 5 kg'] });
  });

  it('knowing nothing yields no names (no rows that assert items)', () => {
    expect(raizFromDevice(null, null, now)).toEqual({ rows: null, names: [] });
  });
});

describe('item names without prices', () => {
  it('a generic item shows category + default size, no brand', () => {
    expect(onboardingItemName({ label: 'Leite', size: '1 L', product: null })).toBe('Leite · 1 L');
    expect(
      trackedItemName({ id: 't', product_id: null, category_label: 'Leite', category_size: '1 L', products: null }),
    ).toBe('Leite · 1 L');
  });

  it('an item-product shows the same name the loaded row shows', () => {
    expect(
      trackedItemName({ id: 't', product_id: 'p', category_label: null, category_size: null, products: { name: 'Óleo Soya 900ml', size_value: 900, size_unit: 'ml' } }),
    ).toBe('Óleo Soya · 900 ml');
  });
});
