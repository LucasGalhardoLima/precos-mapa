-- NÃO APLICADA. Aprovada por Lucas em 2026-12-09 para criação do arquivo;
-- aplicar só depois de dry-run e do merge do PR.
--
-- Remote checkpoint store for the price scrapers (scripts/lib/remote-checkpoint.ts).
-- A GitHub Actions runner loses its local checkpoint files when the job ends, so a
-- crashed ~1h40 Tenda run restarted from zero. State is keyed per scraper
-- (e.g. 'tenda-atacado:discovery') and ignored by the client once older than 12h,
-- so a new day never resumes yesterday's prices.
create table public.scraper_checkpoints (
  key        text primary key,
  payload    jsonb not null,
  updated_at timestamptz not null default now()
);

-- Service role only: RLS on with no policies denies anon/authenticated; the
-- service role bypasses RLS.
alter table public.scraper_checkpoints enable row level security;
revoke all on public.scraper_checkpoints from anon, authenticated;
