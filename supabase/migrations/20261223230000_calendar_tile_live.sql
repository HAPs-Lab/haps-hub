-- =============================================================================
-- 20261223230000_calendar_tile_live.sql
-- Affects: hub (the GAPS Calendar tile), calendar.
--
-- The GAPS Calendar app is released (calendar@0.1.0) and deployed at /haps-hub/calendar/,
-- so its tile on the Hub opens it instead of showing "Coming soon".
--
-- Never edit this file once it has been applied; add a new migration instead.
-- =============================================================================

update public.apps set status = 'live' where key = 'calendar';
