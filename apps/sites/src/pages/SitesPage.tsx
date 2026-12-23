import { useMemo, useState } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, downloadCsv, type Project, type Site, type VocabEntry } from 'core/data';
import {
  Button,
  ButtonLink,
  Chip,
  Empty,
  IconBadge,
  IconButton,
  List,
  ListItem,
  Notice,
  PendingChip,
  Pick,
  Segmented,
  Skeleton,
} from 'core/ui';
import { Download, ListIcon, MapIcon, MapPin, Plus, Search, SlidersHorizontal } from 'core/ui/icons';
import { typeLook, useSites } from '../hooks';
import { labelOf, listFor, matchesSearch } from '../logic';
import { WorldMap } from '../map/WorldMap';

interface View {
  mode: 'list' | 'map';
  query: string;
  region: string;
  type: string;
  status: string;
}

/** What each project looked like last, so that coming back from a site finds it the same. */
const lastViews = new Map<string, View>();

const EXPORT: [title: string, key: keyof Site][] = [
  ['Site code', 'site_code'],
  ['GMP code', 'code_gmp'],
  ['Region', 'region'],
  ['Number', 'number'],
  ['Name', 'name'],
  ['GMP name', 'name_gmp'],
  ['Status', 'status'],
  ['Country', 'country'],
  ['ISO2', 'iso2'],
  ['ISO3', 'iso3'],
  ['Type', 'site_type'],
  ['Latitude', 'latitude'],
  ['Longitude', 'longitude'],
  ['Altitude (m)', 'altitude_m'],
  ['Time zone', 'time_zone'],
  ['Notes', 'notes'],
];

export function SitesPage({ project }: { project: Project }) {
  const { access } = useAuth();
  const { data, error } = useSites();
  const [view, setView] = useState<View>(
    () => lastViews.get(project.id) ?? { mode: 'list', query: '', region: '', type: '', status: 'active' },
  );
  const [more, setMore] = useState(view.status !== 'active');
  const [selected, setSelected] = useState<string | null>(null);

  function change(part: Partial<View>) {
    const next = { ...view, ...part };
    lastViews.set(project.id, next);
    setView(next);
  }

  const mine = useMemo(() => data?.sites.filter((s) => s.project_id === project.id), [data, project.id]);
  const matching = useMemo(
    () =>
      (mine ?? []).filter(
        (s) =>
          matchesSearch(s, view.query) &&
          (!view.region || s.region === view.region) &&
          (!view.type || s.site_type === view.type),
      ),
    [mine, view],
  );
  const shown = matching.filter((s) => view.status === 'all' || s.status === view.status);

  const lists = data?.lists ?? [];
  // Only regions and types some site has: an empty filter helps nobody.
  const used = (list: 'region' | 'site_type', key: 'region' | 'site_type') =>
    listFor(lists, list, project.id).filter((v) => mine?.some((s) => s[key] === v.code));
  const regions = used('region', 'region');
  const types = used('site_type', 'site_type');
  const statuses = listFor(lists, 'site_status', project.id);
  const mayEdit = canEdit(access, 'sites');
  const addHref = `#/new/${project.code}`;

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>{project.code}</h1>
        {mine && <Chip>{shown.length === mine.length ? mine.length : `${shown.length} of ${mine.length}`}</Chip>}
        <div className="hh-row">
          {shown.length > 0 && (
            <IconButton
              icon={Download}
              label="Export these sites"
              onClick={() =>
                downloadCsv(`${project.code}_sites_${new Date().toISOString().slice(0, 10)}.csv`, [
                  EXPORT.map(([title]) => title),
                  ...shown.map((s) => EXPORT.map(([, key]) => s[key])),
                ])
              }
            />
          )}
          {mayEdit && (
            <ButtonLink kind="primary" icon={Plus} href={addHref}>
              Add
            </ButtonLink>
          )}
        </div>
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <Skeleton label="Loading sites…" />}
      {mine?.length === 0 && (
        <Empty icon={MapPin} tone="green" title="No sites yet">
          {mayEdit && (
            <ButtonLink kind="soft" icon={Plus} href={addHref}>
              Add the first one
            </ButtonLink>
          )}
        </Empty>
      )}

      {data && !!mine?.length && (
        <>
          <div className="hh-stack" role="search">
            <div className="st-search__bar">
              <div className="hh-input hh-grow">
                <Search aria-hidden="true" />
                <input
                  className="hh-control"
                  type="search"
                  aria-label="Search sites"
                  placeholder="Search"
                  value={view.query}
                  onChange={(e) => change({ query: e.target.value })}
                />
              </div>
              <Segmented
                label="Show as"
                compact
                value={view.mode}
                onChange={(mode) => change({ mode })}
                options={[
                  { value: 'list', label: 'List', icon: ListIcon },
                  { value: 'map', label: 'Map', icon: MapIcon },
                ]}
              />
              <IconButton
                icon={SlidersHorizontal}
                label="Status"
                kind={view.status !== 'active' ? 'primary' : 'plain'}
                aria-expanded={more}
                onClick={() => setMore(!more)}
              />
            </div>
            {more && (
              <div className="hh-row">
                <Segmented
                  label="Status"
                  value={view.status}
                  onChange={(status) => change({ status })}
                  options={[...statuses.map((s) => ({ value: s.code, label: s.label })), { value: 'all', label: 'All' }]}
                />
              </div>
            )}
            {types.length > 1 && (
              <div className="st-picks" role="group" aria-label="Type of site">
                {types.map((t) => (
                  <Pick
                    key={t.code}
                    {...typeLook(t.code)}
                    on={view.type === t.code}
                    onClick={() => change({ type: view.type === t.code ? '' : t.code })}
                  >
                    {t.label}
                  </Pick>
                ))}
              </div>
            )}
            {regions.length > 1 && (
              <div className="st-picks" role="group" aria-label="Region">
                {regions.map((r) => (
                  <Pick
                    key={r.code}
                    on={view.region === r.code}
                    onClick={() => change({ region: view.region === r.code ? '' : r.code })}
                  >
                    {r.label}
                  </Pick>
                ))}
              </div>
            )}
          </div>
          <p className="hh-visually-hidden" aria-live="polite">
            {shown.length} of {mine.length} shown
          </p>
          {shown.length === 0 && (
            <Empty title="No site matches">
              {matching.length > 0 && (
                <Button
                  onClick={() => {
                    change({ status: 'all' });
                    setMore(true);
                  }}
                >
                  Show {matching.length} that {matching.length === 1 ? 'is' : 'are'} not active
                </Button>
              )}
            </Empty>
          )}
          {view.mode === 'map' ? (
            <SitesMap sites={shown} selected={selected} onSelect={setSelected} statuses={statuses} />
          ) : (
            <List grid label="Sites">
              {shown.map((s) => (
                <SiteItem key={s.id} site={s} statuses={statuses} />
              ))}
            </List>
          )}
        </>
      )}
    </div>
  );
}

function SiteItem({ site, statuses }: { site: Site; statuses: VocabEntry[] }) {
  const inactive = site.status !== 'active';
  const look = typeLook(site.site_type);
  return (
    <ListItem
      href={`#/site/${site.id}`}
      faded={inactive}
      lead={<IconBadge icon={look.icon} tone={look.tone} look={inactive ? 'soft' : 'full'} />}
      title={site.name}
      meta={
        <>
          <span className="hh-mono">{site.short_code}</span> · {site.country}
        </>
      }
      trail={
        <>
          <PendingChip pending={site.needs_review} />
          {inactive && <Chip>{labelOf(statuses, site.status)}</Chip>}
        </>
      }
    />
  );
}

function SitesMap({
  sites,
  statuses,
  selected,
  onSelect,
}: {
  sites: Site[];
  statuses: VocabEntry[];
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const points = sites.flatMap((s) =>
    s.latitude === null || s.longitude === null
      ? []
      : [
          {
            id: s.id,
            latitude: s.latitude,
            longitude: s.longitude,
            label: `${s.short_code} ${s.name}`,
            tone: typeLook(s.site_type).tone,
            hollow: s.status !== 'active',
          },
        ],
  );
  const site = sites.find((s) => s.id === selected);
  const missing = sites.length - points.length;
  return (
    <>
      <WorldMap points={points} selected={selected} onSelect={onSelect}>
        {site && (
          <List label="Chosen site">
            <SiteItem site={site} statuses={statuses} />
          </List>
        )}
      </WorldMap>
      {missing > 0 && (
        <p className="hh-meta">
          {missing} {missing === 1 ? 'site has' : 'sites have'} no coordinates and {missing === 1 ? 'is' : 'are'} not on the map.
        </p>
      )}
    </>
  );
}
