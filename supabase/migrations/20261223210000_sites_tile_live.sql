-- =============================================================================
-- 20261223210000_sites_tile_live.sql
-- Affects: hub (the Sampling Sites tile), sites.
--
-- The Sampling Sites app is released (sites@0.1.0) and deployed at /haps-hub/sites/,
-- so its tile on the Hub opens it instead of showing "Coming soon".
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

update public.apps set status = 'live' where key = 'sites';
