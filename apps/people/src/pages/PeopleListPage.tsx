import { useMemo, useState } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, canReview } from 'core/data';
import { Avatar, ButtonLink, Chip, Empty, IconButton, List, ListItem, Notice, PendingChip, Pick, Segmented, Skeleton } from 'core/ui';
import { Crown, Search, SlidersHorizontal, UserPlus } from 'core/ui/icons';
import { kindLook, usePeople, usePersonKinds } from '../hooks';
import { byName, matchesSearch } from '../logic';

type StatusFilter = 'active' | 'left' | 'all';
type LoginFilter = 'any' | 'with' | 'without';

export function PeopleListPage() {
  const { access } = useAuth();
  const { data, error } = usePeople();
  const kinds = usePersonKinds();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState<StatusFilter>('active');
  const [login, setLogin] = useState<LoginFilter>('any');
  const [more, setMore] = useState(false);

  const people = data?.people;
  const shown = useMemo(
    () =>
      (people ?? [])
        .filter((p) => matchesSearch(p, query))
        .filter((p) => !kind || p.kind === kind)
        .filter((p) => (status === 'all' ? true : status === 'active' ? p.active : !p.active))
        .filter((p) => (login === 'any' ? true : login === 'with' ? p.has_login : !p.has_login))
        .sort(byName),
    [people, query, kind, status, login],
  );
  // Only kinds somebody has: an empty filter helps nobody.
  const usedKinds = kinds.entries.filter((k) => people?.some((p) => p.kind === k.code));
  const filtered = status !== 'active' || login !== 'any';

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>People</h1>
        {canEdit(access, 'people') && (
          <ButtonLink kind="primary" icon={UserPlus} href="#/new">
            Add
          </ButtonLink>
        )}
      </div>

      <div className="hh-stack pp-search" role="search">
        <div className="pp-search__bar">
          <div className="hh-input hh-search hh-grow">
            <Search aria-hidden="true" />
            <input
              type="search"
              className="hh-control"
              aria-label="Search people"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <IconButton
            icon={SlidersHorizontal}
            label="Filters"
            kind={filtered ? 'primary' : 'plain'}
            aria-expanded={more}
            onClick={() => setMore(!more)}
          />
        </div>
        {more && (
          <div className="hh-row pp-arrive">
            <Segmented
              label="Status"
              value={status}
              onChange={setStatus}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'left', label: 'Left' },
                { value: 'all', label: 'All' },
              ]}
            />
            {canReview(access, 'people') && (
              <Segmented
                label="Login"
                value={login}
                onChange={setLogin}
                options={[
                  { value: 'any', label: 'Any' },
                  { value: 'with', label: 'Has login' },
                  { value: 'without', label: 'No login' },
                ]}
              />
            )}
          </div>
        )}
        {usedKinds.length > 1 && (
          <div className="pp-picks" role="group" aria-label="Kind of person">
            {usedKinds.map((k) => {
              const on = kind === k.code;
              return (
                <Pick key={k.code} {...kindLook(k.code)} on={on} onClick={() => setKind(on ? '' : k.code)}>
                  {k.label}
                </Pick>
              );
            })}
          </div>
        )}
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <Skeleton label="Loading people…" />}
      {people && (
        <>
          <p className="hh-visually-hidden" aria-live="polite">
            {shown.length} of {people.length} shown
          </p>
          {shown.length === 0 && <Empty title="Nobody matches" />}
          <List grid label="People">
            {shown.map((p) => (
              <ListItem
                key={p.id}
                href={`#/person/${p.id}`}
                faded={!p.active}
                lead={<Avatar name={p.full_name} initials={p.initials} tone={kindLook(p.kind).tone} quiet={!p.active} />}
                title={p.full_name}
                meta={p.affiliation || kinds.label(p.kind)}
                trail={
                  <>
                    {p.id === data.adminId && (
                      <Chip icon={Crown} tone="amber">
                        Admin
                      </Chip>
                    )}
                    <PendingChip pending={p.needs_review} />
                    {!p.active && <Chip>Left</Chip>}
                  </>
                }
              />
            ))}
          </List>
        </>
      )}
    </div>
  );
}
