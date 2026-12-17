-- Remove o que sobrou do Cosmos (Bluesoft) no banco: o catálogo semeado por ele
-- foi abandonado (scraped é o padrão desde 2026-09-15) e todo o código que o
-- usava foi removido (#132, #133).
--
-- Verificado antes de escrever (somente leitura, 2026-12-17): nenhuma função,
-- view, policy ou trigger referencia estes objetos; o único índice é a chave
-- primária da própria tabela. Dados descartados: 43 linhas em cosmos_gpc_map e
-- 24.090 valores de products.cosmos_synced_at (só um carimbo de data).

DROP TABLE IF EXISTS public.cosmos_gpc_map;
ALTER TABLE public.products DROP COLUMN IF EXISTS cosmos_synced_at;
