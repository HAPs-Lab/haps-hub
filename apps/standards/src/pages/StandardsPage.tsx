import { useLayoutEffect, useMemo, useState } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, downloadCsv, formatAmount, isStandardSource, type Standard } from 'core/data';
import { Button, ButtonLink, Chip, Dialog, Empty, IconBadge, IconButton, List, ListItem, Notice, PendingChip, Pick, Segmented, Skeleton } from 'core/ui';
import { Atom, Download, Droplet, Droplets, FlaskConical, Plus, Search, SlidersHorizontal } from 'core/ui/icons';
import { roleTone, useRegister, type Register } from '../hooks';
import { byNewest, find, foundBy, isAllEmpty, recipeSummary } from '../logic';
import { goTo } from '../nav';
import { Concentration, FirstFew, Vial, VialDots } from '../parts';
import { kindOf } from '../recipe';

interface View {
  query: string;
  role: string;
  kind: 'all' | 'mix' | 'dilution';
  vials: 'all' | 'left';
}

/** What the list looked like last, so that coming back from a standard finds it the same. */
let lastView: View = { query: '', role: '', kind: 'all', vials: 'all' };
let lastScroll = 0;

export function StandardsPage() {
  const { access } = useAuth();
  const { data, error } = useRegister();
  const [view, setView] = useState(lastView);
  const [more, setMore] = useState(view.kind !== 'all' || view.vials !== 'all');
  const [adding, setAdding] = useState(false);
  const mayEdit = canEdit(access, 'standards');
  const ready = !!data;

  // Back from a standard: the list is where it was left.
  useLayoutEffect(() => {
    if (!ready) return;
    window.scrollTo(0, lastScroll);
    return () => {
      lastScroll = window.scrollY;
    };
  }, [ready]);

  function change(part: Partial<View>) {
    lastView = { ...view, ...part };
    setView(lastView);
  }

  const shown = useMemo(
    () =>
      data &&
      find(view.query, data.standards, data.words)
        .filter(
          (s) =>
            (!view.role || s.standard_role === view.role) &&
            (view.kind === 'all' || kindOf(s.recipe) === view.kind) &&
            (view.vials === 'all' || !isAllEmpty(s)),
        )
        .sort(byNewest),
    [data, view],
  );
  const total = data?.standards.length ?? 0;
  const roles = data?.roles.filter((r) => data.standards.some((s) => s.standard_role === r.code)) ?? [];
  const filtered = view.kind !== 'all' || view.vials !== 'all';

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Standards</h1>
        {!!shown && total > 0 && <Chip>{shown.length === total ? total : `${shown.length} of ${total}`}</Chip>}
        <div className="hh-row">
          {data && !!shown?.length && <IconButton icon={Download} label="Export these standards" onClick={() => exportCsv(shown, data)} />}
          {mayEdit && (
            <Button kind="primary" icon={Plus} onClick={() => setAdding(true)}>
              Add
            </Button>
          )}
        </div>
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <Skeleton label="Loading standards…" />}
      {data && total === 0 && (
        <Empty icon={FlaskConical} tone="pink" title="No standards yet">
          {mayEdit && (
            <div className="hh-row">
              {data.chemicals.length === 0 && (
                <ButtonLink kind="primary" icon={Atom} href="#/chemicals">
                  Start with the chemicals
                </ButtonLink>
              )}
              <Button kind="soft" icon={Plus} onClick={() => setAdding(true)}>
                Add a standard
              </Button>
            </div>
          )}
        </Empty>
      )}

      {data && shown && total > 0 && (
        <>
          <div className="hh-stack" role="search">
            <div className="sd-search">
              <div className="hh-input hh-grow">
                <Search aria-hidden="true" />
                <input
                  className="hh-control"
                  type="search"
                  aria-label="Search standards"
                  placeholder="Code, name or chemical"
                  value={view.query}
                  onChange={(e) => change({ query: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && view.query.trim() && shown[0] && goTo(`#/standard/${shown[0].id}`)}
                />
              </div>
              <IconButton
                icon={SlidersHorizontal}
                label="More filters"
                kind={filtered ? 'primary' : 'plain'}
                aria-expanded={more}
                onClick={() => setMore(!more)}
              />
            </div>
            {more && (
              <div className="hh-row">
                <Segmented
                  label="Kind"
                  value={view.kind}
                  onChange={(kind) => change({ kind })}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'mix', label: 'Stocks', tone: 'pink' },
                    { value: 'dilution', label: 'Dilutions', tone: 'pink' },
                  ]}
                />
                <Segmented
                  label="Vials"
                  value={view.vials}
                  onChange={(vials) => change({ vials })}
                  options={[
                    { value: 'all', label: 'With empty' },
                    { value: 'left', label: 'Not empty', tone: 'pink' },
                  ]}
                />
              </div>
            )}
            {roles.length > 1 && (
              <div className="sd-picks" role="group" aria-label="Use">
                {roles.map((r) => (
                  <Pick key={r.code} icon={Droplet} tone={roleTone(r.code)} on={view.role === r.code} onClick={() => change({ role: view.role === r.code ? '' : r.code })}>
                    {r.label}
                  </Pick>
                ))}
              </div>
            )}
          </div>
          <p className="hh-visually-hidden" aria-live="polite">
            {shown.length} of {total} shown
          </p>
          {shown.length === 0 && <Empty title="No standard matches" />}
          <FirstFew items={shown} count={60}>{(few) => <Cards label="Standards" standards={few} register={data} query={view.query} />}</FirstFew>
        </>
      )}

      <Dialog open={adding} onClose={() => setAdding(false)} title="Add a standard" icon={FlaskConical}>
        <div className="sd-kinds">
          <KindLink href="#/new/mix" icon={FlaskConical} tone="pink" title="Stock solution" text="From chemicals, or mixing standards" />
          <KindLink href="#/new/dilution" icon={Droplets} tone="blue" title="Dilution" text="Of one standard" />
        </div>
        <p className="hh-meta">
          An older one? <a href="#/new/later">Save only its code</a> and add the recipe later.
        </p>
      </Dialog>
    </div>
  );
}

export function KindLink({ href, icon, tone, title, text }: { href: string; icon: typeof Droplet; tone: 'pink' | 'blue'; title: string; text: string }) {
  return (
    <a className="sd-kind" href={href} data-tone={tone}>
      <IconBadge icon={icon} />
      <strong>{title}</strong>
      <span className="hh-small">{text}</span>
    </a>
  );
}

/** Cards of standards; each opens its page. */
export function Cards({ label, standards, register, query = '' }: { label: string; standards: Standard[]; register: Register; query?: string }) {
  return (
    <div className="sd-cards">
      <List grid label={label}>
        {standards.map((s) => {
          const empty = isAllEmpty(s);
          const content = register.contents.get(s.id);
          const source = kindOf(s.recipe) === 'dilution' ? s.recipe!.sources[0]! : null;
          const inside = [...(content?.chemicals.keys() ?? [])].flatMap((id) => register.chemical(id) ?? []);
          const found = query.trim() ? foundBy(query, [s.code, s.name], inside) : [];
          return (
            <ListItem
              key={s.id}
              href={`#/standard/${s.id}`}
              faded={empty}
              lead={<Vial tone={roleTone(s.standard_role)} empty={empty} />}
              title={
                <span className="sd-code">
                  {s.code} <VialDots standard={s} />
                  {empty && <Chip>Empty</Chip>}
                  <PendingChip pending={s.needs_review} />
                </span>
              }
              meta={
                <>
                  {s.name}
                  {source && isStandardSource(source) && <span className="sd-from">from {register.codeOf(source.standard_id, source.vial)}</span>}
                  {found.length > 0 && (
                    <span className="sd-found">
                      {found.slice(0, 3).map((id) => (
                        <span key={id}>
                          {register.chemicalName(id)} <strong>{formatAmount(content!.chemicals.get(id)!, 4)}</strong>
                        </span>
                      ))}
                      {found.length > 3 && <span>+{found.length - 3}</span>}
                    </span>
                  )}
                </>
              }
              trail={content?.chemicals.size ? <Concentration content={content} /> : <span className="hh-meta">No recipe yet</span>}
            />
          );
        })}
      </List>
    </div>
  );
}

/** One line per chemical in each standard. */
function exportCsv(standards: Standard[], register: Register) {
  const rows = standards.flatMap((s) => {
    const role = register.roles.find((r) => r.code === s.standard_role)?.label;
    const maker = register.people.find((p) => p.id === s.prepared_by)?.full_name;
    const own = [s.code, s.name, role, recipeSummary(s.recipe, register.codeOf), s.vials, s.empty_vials.length, maker ?? s.initials, s.prepared_on];
    const inside = [...(register.contents.get(s.id)?.chemicals ?? [])];
    if (!inside.length) return [[...own, null, null, null, s.notes]];
    return inside.map(([id, value]) => [
      ...own,
      register.chemicalName(id),
      register.chemicals.find((c) => c.id === id)?.cas,
      Number(value.toPrecision(10)),
      s.notes,
    ]);
  });
  const today = new Date().toLocaleDateString('en-CA');
  downloadCsv(`standards_${today}.csv`, [
    ['Code', 'Name', 'Use', 'Made as', 'Vials', 'Empty vials', 'Made by', 'Made on', 'Chemical', 'CAS', 'Concentration (pg/µL)', 'Notes'],
    ...rows,
  ]);
}
