import { friendlyError, supabase, type HubApp } from 'core/data';
import { appUrl } from 'core/ui';

export async function fetchApps(): Promise<HubApp[]> {
  const { data, error } = await supabase
    .from('apps')
    .select('*')
    .neq('key', 'hub')
    .neq('status', 'retired')
    .order('sort_order');
  if (error) throw new Error(friendlyError(error));
  return data as HubApp[];
}

export function appHref(app: HubApp): string {
  return app.external_url ?? appUrl(app.key, app.path ?? app.key);
}
