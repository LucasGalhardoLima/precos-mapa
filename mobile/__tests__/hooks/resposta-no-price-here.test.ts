// Defect (simulator capture 2026-12-18, Patéko 1kg id 29047d6c…, only Jaú Serve
// has a price, 85 days old, user at Savegnago): the "Sem preço hoje" Resposta
// shows an empty ONDE with just "ver todos os mercados ›". Decisão 5 (Lucas,
// 2026-12-17): "aqui" is about the place, not the product — when the chosen
// market has no price today the Resposta shows a gray "você está aqui ·
// trocar ›" row, "so 'trocar' never disappears". buildRespostaView hardcodes
// hereAbsent: null in no-price mode, so that rule only holds when SOME chain
// is fresh.
import { buildRespostaView, type ProductInfo, type RawStorePrice } from '@/lib/resposta';

const NOW = new Date('2026-09-23T12:00:00Z');
const product: ProductInfo = { id: 'p1', name: 'Arroz Patéko Tipo 1', brand: 'Patéko', ean: '7891234567890', imageUrl: null, sizeValue: 1000, sizeUnit: 'g' };
const stale = (over: Partial<RawStorePrice>): RawStorePrice => ({
  store_id: 's1', store_name: 'Jaú Serve', price: 5.49, distance_km: 1.2,
  last_price_date: '2026-06-30T10:00:00Z', store_logo_initial: 'J', store_logo_color: '#000', ...over,
});

describe('buildRespostaView — no-price keeps the "aqui" row (decisão 5)', () => {
  it('reports the chosen chain as hereAbsent when nothing is fresh and it has no row', () => {
    const view = buildRespostaView(product, [stale({})], NOW, 'Savegnago');
    expect(view.mode).toBe('no-price');
    expect(view.hereAbsent).toBe('Savegnago');
  });

  it('also when the chosen chain only has an old price', () => {
    const view = buildRespostaView(product, [stale({ store_id: 's2', store_name: 'Savegnago', distance_km: 0.5 })], NOW, 'Savegnago');
    expect(view.mode).toBe('no-price');
    expect(view.hereAbsent).toBe('Savegnago');
  });

  it('control: no location, no "aqui" row', () => {
    expect(buildRespostaView(product, [stale({})], NOW, null).hereAbsent).toBeNull();
  });
});
