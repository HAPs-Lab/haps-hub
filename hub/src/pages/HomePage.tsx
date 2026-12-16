import { useEffect, useState } from 'react';
import { useAuth } from 'core/auth';
import { canView, hasAnyAccess, roleIn, supabase, type HubApp } from 'core/data';
import { Notice } from 'core/ui';

/** Where an app lives on the site: apps/<path>/ next to the Hub. */
function appHref(app: HubApp): string {
  if (app.external_url) return app.external_url;
  return `${import.meta.env.BASE_URL}${app.path ?? app.key}/`;
}

export function HomePage() {
  const { access } = useAuth();
  const [apps, setApps] = useState<HubApp[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('apps')
      .select('*')
      .neq('key', 'hub')
      .order('sort_order')
      .then(({ data, error: e }) => {
        if (e) setError(e.message);
        else setApps(data as HubApp[]);
      });
  }, []);

  const visible = (apps ?? []).filter(
    (a) => a.external_url || a.is_public || canView(access, a.key),
  );

  return (
    <div className="hh-stack">
      <div>
        <h1>Welcome{access?.person ? `, ${access.person.full_name}` : ''}</h1>
        <p className="hh-muted">
          The HAPs Lab tools for the GAPS and GAPS-MC networks. Your apps are below.
        </p>
      </div>
      {!hasAnyAccess(access) && (
        <Notice>
          You have no app roles yet. Ask the HAPs Hub admin to give you access to the apps you need.
        </Notice>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {!apps && !error && <p className="hh-muted">Loading apps…</p>}
      <div className="hh-tiles">
        {visible.map((app) => {
          const role = roleIn(access, app.key);
          const live = app.status === 'live';
          const body = (
            <>
              <span className="hh-tile__title">{app.name}</span>
              <span className="hh-small hh-muted">{app.description}</span>
              <span className="hh-row">
                {!live && <span className="hh-chip">Coming soon</span>}
                {app.is_public && <span className="hh-chip">Public</span>}
                {app.external_url && <span className="hh-chip">Opens in a new tab</span>}
                {role && !app.external_url && <span className="hh-chip">{role}</span>}
              </span>
            </>
          );
          return live ? (
            <a
              key={app.key}
              className="hh-tile"
              href={appHref(app)}
              {...(app.external_url ? { target: '_blank', rel: 'noreferrer' } : {})}
            >
              {body}
            </a>
          ) : (
            <div key={app.key} className="hh-tile" aria-disabled="true">
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}
