-- =============================================================================
-- 20261224170000_standards_tile_live.sql
-- Affects: hub (the Standards tile), standards.
--
-- The Standards app is released (standards@0.1.0) and deployed at /haps-hub/standards/,
-- so its tile on the Hub opens it instead of showing "Coming soon".
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

update public.apps set status = 'live' where key = 'standards';
