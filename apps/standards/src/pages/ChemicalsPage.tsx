import { useLayoutEffect, useMemo, useState } from 'react';
import { useAuth } from 'core/auth';
import { canEdit } from 'core/data';
import { Button, Chip, Dialog, Empty, IconBadge, List, ListItem, Notice, PendingChip, Pick, Skeleton } from 'core/ui';
import { Atom, Plus, Search } from 'core/ui/icons';
import { useRegister } from '../hooks';
import { matches } from '../logic';
import { goTo } from '../nav';
import { NewChemicals } from './NewChemicals';

/** What the list looked like last, so that coming back from a chemical finds it the same. */
let last = { query: '', group: '', scroll: 0 };

/** The lab's list of chemicals. */
export function ChemicalsPage() {
  const { access } = useAuth();
  const { data, error, reload } = useRegister();
  const [query, setQuery] = useState(last.query);
  const [group, setGroup] = useState(last.group);
  const [adding, setAdding] = useState(false);
  const mayEdit = canEdit(access, 'standards');
  const ready = !!data;

  useLayoutEffect(() => {
    if (ready) window.scrollTo(0, last.scroll);
  }, [ready]);
  useLayoutEffect(
    () => () => {
      last = { query, group, scroll: window.scrollY };
    },
    [query, group],
  );

  const classes = useMemo(
    () => [...new Set(data?.chemicals.map((c) => c.compound_class).filter((c): c is string => !!c))].sort(),
    [data],
  );
  const shown = useMemo(
    () =>
      data?.chemicals
        .filter((c) => (!group || c.compound_class === group) && (!query.trim() || matches(query, [c.name, c.synonyms, c.cas, c.compound_class])))
        .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })),
    [data, query, group],
  );
  const total = data?.chemicals.length ?? 0;
  /** In how many standards each one is. */
  const uses = useMemo(() => {
    const count = new Map<string, number>();
    for (const content of data?.contents.values() ?? []) for (const id of content.chemicals.keys()) count.set(id, (count.get(id) ?? 0) + 1);
    return count;
  }, [data]);

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Chemicals</h1>
        {!!shown && total > 0 && <Chip>{shown.length === total ? total : `${shown.length} of ${total}`}</Chip>}
        {mayEdit && (
          <Button kind="primary" icon={Plus} onClick={() => setAdding(true)}>
            Add
          </Button>
        )}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <Skeleton label="Loading chemicals…" />}
      {data && total === 0 && <Empty icon={Atom} tone="pink" title="No chemicals yet" />}
      {data && shown && total > 0 && (
        <>
          <div className="hh-stack" role="search">
            <div className="hh-input">
              <Search aria-hidden="true" />
              <input
                className="hh-control"
                type="search"
                aria-label="Search chemicals"
                placeholder="Name or CAS number"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && query.trim() && shown[0] && goTo(`#/chemical/${shown[0].id}`)}
              />
            </div>
            {classes.length > 1 && (
              <div className="sd-picks" role="group" aria-label="Class">
                {classes.map((c) => (
                  <Pick key={c} on={group === c} onClick={() => setGroup(group === c ? '' : c)}>
                    {c}
                  </Pick>
                ))}
              </div>
            )}
          </div>
          {shown.length === 0 && <Empty title="No chemical matches" />}
          <List grid label="Chemicals">
            {shown.map((c) => (
              <ListItem
                key={c.id}
                href={`#/chemical/${c.id}`}
                lead={<IconBadge icon={Atom} look="soft" />}
                title={c.name}
                meta={[c.compound_class, c.cas].filter(Boolean).join(' · ')}
                trail={
                  <>
                    <PendingChip pending={c.needs_review} />
                    {uses.has(c.id) && <span className="hh-meta">{uses.get(c.id) === 1 ? '1 standard' : `${uses.get(c.id)} standards`}</span>}
                  </>
                }
              />
            ))}
          </List>
        </>
      )}
      <Dialog open={adding} onClose={() => setAdding(false)} title="New chemicals" icon={Atom}>
        <NewChemicals
          chemicals={data?.chemicals ?? []}
          onSaved={() => {
            setAdding(false);
            reload();
          }}
        />
      </Dialog>
    </div>
  );
}
