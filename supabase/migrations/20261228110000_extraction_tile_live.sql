-- =============================================================================
-- 20261228110000_extraction_tile_live.sql
-- Affects: hub (the Extraction Tracker tile), extraction.
--
-- The Extraction Tracker is released (extraction@0.1.0) and deployed at
-- /haps-hub/extraction/, so its tile on the Hub opens it instead of showing "Coming soon".
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

update public.apps set status = 'live' where key = 'extraction';
