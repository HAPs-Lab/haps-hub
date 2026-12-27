import { useCallback, useMemo, useState } from 'react';
import { AppBadge, appLook, Avatar, Chip, Empty, List, ListItem, Notice, Pick, ROLE_LOOKS, Skeleton } from 'core/ui';
import { Crown } from 'core/ui/icons';
import { fetchApps, fetchRoles } from '../data';
import { kindLook, useLoad, usePeople } from '../hooks';
import { byName, effectiveRole, roleApps } from '../logic';

/** The more somebody can do, the fuller the icon. */
const BADGE = { viewer: 'outline', contributor: 'soft', editor: 'full' } as const;

/** Overview: who can open which app. Roles are changed on each person's page. */
export function AccessPage() {
  const people = usePeople();
  const load = useCallback(async () => {
    const [apps, roles] = await Promise.all([fetchApps(), fetchRoles()]);
    return { apps: roleApps(apps), roles };
  }, []);
  const { data, error: rolesError } = useLoad(load);
  const [app, setApp] = useState('');

  const rows = useMemo(() => {
    if (!people.data || !data) return [];
    const { adminId } = people.data;
    return people.data.people
      .filter((p) => p.active)
      .map((person) => ({
        person,
        isAdmin: person.id === adminId,
        roles: data.apps.flatMap((a) => {
          const role = effectiveRole(person.kind, data.roles.find((r) => r.person_id === person.id && r.app === a.key)?.role);
          return role === 'none' ? [] : [{ app: a.key, role }];
        }),
        given: data.roles.some((r) => r.person_id === person.id),
      }))
      .filter((r) => r.person.has_login || r.given)
      .filter((r) => !app || r.isAdmin || r.roles.some((x) => x.app === app))
      .sort((a, b) => byName(a.person, b.person));
  }, [people.data, data, app]);

  const error = people.error ?? rolesError;

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Access</h1>
        <div className="pp-key hh-meta" aria-hidden="true">
          {(['editor', 'contributor', 'viewer'] as const).map((r) => (
            <span key={r}>
              <span className={`hh-badge hh-badge--${BADGE[r]}`} /> {ROLE_LOOKS[r].label}
            </span>
          ))}
        </div>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {!error && (!people.data || !data) && <Skeleton />}
      {data && people.data && (
        <>
          <div className="pp-picks" role="group" aria-label="Show who can open">
            {data.apps.map((a) => {
              const on = app === a.key;
              return (
                <Pick key={a.key} {...appLook(a.key)} on={on} onClick={() => setApp(on ? '' : a.key)}>
                  {a.name}
                </Pick>
              );
            })}
          </div>
          {rows.length === 0 && <Empty title="Nobody yet" />}
          <List label="Who can open what">
            {rows.map(({ person, isAdmin, roles }) => (
              <ListItem
                key={person.id}
                href={`#/person/${person.id}`}
                lead={<Avatar name={person.full_name} initials={person.initials} tone={kindLook(person.kind).tone} />}
                title={person.full_name}
                meta={!person.has_login ? 'No login yet' : roles.length === 0 && !isAdmin ? 'No apps yet' : undefined}
                trail={
                  isAdmin ? (
                    <Chip icon={Crown} tone="amber">
                      Everything
                    </Chip>
                  ) : (
                    <span className="pp-access">
                      {data.apps.map((a) => {
                        const role = roles.find((r) => r.app === a.key)?.role;
                        if (!role) return <span key={a.key} className="pp-access__none" />;
                        return (
                          <span key={a.key} title={`${a.name}: ${role}`}>
                            <AppBadge app={a.key} size="sm" look={BADGE[role]} />
                            <span className="hh-visually-hidden">
                              {a.name}: {role}.
                            </span>
                          </span>
                        );
                      })}
                    </span>
                  )
                }
              />
            ))}
          </List>
        </>
      )}
    </div>
  );
}
