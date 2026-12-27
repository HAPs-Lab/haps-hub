-- =============================================================================
-- 20261227150000_sample_bank_tile_live.sql
-- Affects: hub (the Sample Bank tile), sample-bank.
--
-- The Sample Bank is released (sample-bank@0.1.0) and deployed at /haps-hub/sample-bank/,
-- so its tile on the Hub opens it instead of showing "Coming soon".
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

update public.apps set status = 'live' where key = 'sample-bank';
