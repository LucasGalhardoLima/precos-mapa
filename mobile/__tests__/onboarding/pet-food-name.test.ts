jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

import { isPetFoodName } from '@/lib/onboarding';

// Nomes reais do catálogo (2026-12-17) que apareciam em "Arroz · 5 kg".
const PET = [
  'Aimento Cão Baw Waw Adulto Mini Carne-Frango-Arroz',
  'Alimento Cão Baw Waw Adulto Raças Peq. Car-Fg--Arroz',
  'Alimento para Cães Adultos Médios e Grandes Carne, Frango e Arroz Baw Waw Pacote',
  'Alimento Cão Baw Waw Filhotes Med Gde Carne Frango Arroz',
  'Ração Seca Gatos Adultos Frango e Arroz 1kg',
  'Racao Premier Cachorro Adulto 5kg',
];
const HUMAN = ['Arroz 7 Povos Pacote 5 kg', 'Arroz Branco Patéko Tipo 1 Pacote 5kg', 'Arroz Integral Urbano 1Kg', 'Macarrão Espaguete 500g', 'Gatorade Laranja 500ml'];

describe('isPetFoodName', () => {
  it.each(PET)('flags pet food: %s', (name) => expect(isPetFoodName(name)).toBe(true));
  it.each(HUMAN)('keeps human food: %s', (name) => expect(isPetFoodName(name)).toBe(false));
});
