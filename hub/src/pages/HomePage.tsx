import { useAuth } from 'core/auth';
import { canView, hasAnyAccess, type HubApp } from 'core/data';
import { AppBadge, appLook, Loading, Notice, useLoad } from 'core/ui';
import { ArrowUpRight } from 'core/ui/icons';
import { appHref, fetchApps } from '../apps';

export function HomePage() {
  const { access } = useAuth();
  const { data: apps, error } = useLoad(fetchApps);

  const visible = (apps ?? []).filter((a) => a.external_url || a.is_public || canView(access, a.key));
  const live = visible.filter((a) => a.status === 'live');
  const planned = visible.filter((a) => a.status !== 'live');
  const firstName = access?.person?.full_name.split(' ')[0];

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Hi{firstName ? ` ${firstName}` : ''}</h1>
      </div>
      {!hasAnyAccess(access) && <Notice>You have no apps yet. Ask the Hub admin to add the ones you need.</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {!apps && !error && <Loading label="Loading apps…" />}
      <ul className="hh-tiles" aria-label="Apps">
        {live.map((app) => (
          <li key={app.key}>
            <Tile app={app} />
          </li>
        ))}
      </ul>
      {planned.length > 0 && (
        <section className="hh-stack hb-soon">
          <h2>Coming soon</h2>
          <ul className="hh-tiles">
            {planned.map((app) => (
              <li key={app.key} className="hh-tile hh-tile--soon">
                <AppBadge app={app.key} size="lg" look="soft" />
                <span className="hh-tile__name">{app.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Tile({ app }: { app: HubApp }) {
  const { tone } = appLook(app.key);
  return (
    <a
      className="hh-tile"
      data-tone={tone}
      href={appHref(app)}
      {...(app.external_url ? { target: '_blank', rel: 'noreferrer' } : {})}
    >
      <AppBadge app={app.key} size="lg" />
      <span className="hh-tile__name">{app.name}</span>
      {app.external_url && (
        <span className="hh-tile__mark">
          <ArrowUpRight aria-hidden="true" />
          <span className="hh-visually-hidden">Opens in a new tab</span>
        </span>
      )}
    </a>
  );
}
