-- =============================================================================
-- 20261216210000_people_tile_live.sql
-- Affects: hub (the People tile), people.
--
-- The People app is released (people@0.1.0) and deployed at /haps-hub/people/,
-- so its tile on the Hub opens it instead of showing "Coming soon".
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

update public.apps set status = 'live' where key = 'people';
