-- Which app tiles are live on the Hub. Each app's tile is switched to live by its
-- own migration once the app is released and deployed.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

select is((select status from public.apps where key = 'hub'), 'live', 'the Hub is live');
select is((select status from public.apps where key = 'people'), 'live', 'the People tile is live');
select is((select path from public.apps where key = 'people'), 'people', 'the People tile opens /haps-hub/people/');
select is((select status from public.apps where key = 'sites'), 'live', 'the Sampling Sites tile is live');
select is((select path from public.apps where key = 'sites'), 'sites', 'the Sampling Sites tile opens /haps-hub/sites/');
select is((select status from public.apps where key = 'calendar'), 'live', 'the GAPS Calendar tile is live');
select is((select path from public.apps where key = 'calendar'), 'calendar', 'the GAPS Calendar tile opens /haps-hub/calendar/');
select is((select status from public.apps where key = 'standards'), 'live', 'the Standards tile is live');
select is((select path from public.apps where key = 'standards'), 'standards', 'the Standards tile opens /haps-hub/standards/');
select is((select status from public.apps where key = 'sample-bank'), 'live', 'the Sample Bank tile is live');
select is((select path from public.apps where key = 'sample-bank'), 'sample-bank', 'the Sample Bank tile opens /haps-hub/sample-bank/');
select is((select status from public.apps where key = 'extraction'), 'live', 'the Extraction Tracker tile is live');
select is((select path from public.apps where key = 'extraction'), 'extraction', 'the Extraction Tracker tile opens /haps-hub/extraction/');
select is((select status from public.apps where key = 'air-volume'), 'planned', 'apps not released yet still show Coming soon');

select * from finish();
rollback;
