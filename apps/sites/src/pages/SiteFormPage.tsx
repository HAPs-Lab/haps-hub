import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, canReview, type Project, type Site, type VocabEntry } from 'core/data';
import { Button, ButtonLink, IconBadge, Notice, Segmented, Skeleton } from 'core/ui';
import { Check, MapPin, X } from 'core/ui/icons';
import { COUNTRIES } from '../countries';
import { createSite, updateSite, type SiteDraft } from '../data';
import { typeLook, useLoad, useSites } from '../hooks';
import { listFor, nextNumber, parseNumber, roundPlace, shortCode, siteError, validateSite } from '../logic';
import { goTo } from '../nav';
import { findCountry, guessZone, loadZoneLookup, zoneOptions } from '../place';

/** Add a site to a project, or edit one. */
export function SiteFormPage({
  projectId,
  siteId,
  onSite,
}: {
  projectId?: string;
  siteId?: string;
  onSite?: (projectId: string) => void;
}) {
  const { access } = useAuth();
  const { data, error } = useSites();
  const site = siteId ? data?.sites.find((s) => s.id === siteId) : undefined;
  const siteProject = site?.project_id;

  useEffect(() => {
    if (siteProject) onSite?.(siteProject);
  }, [siteProject, onSite]);

  if (!canEdit(access, 'sites')) {
    return <Notice>You can see sites but not change them. Ask the Hub admin for the contributor role.</Notice>;
  }
  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={3} />;
  const project = data.projects.find((p) => p.id === (site?.project_id ?? projectId));
  if ((siteId && !site) || !project) return <Notice kind="error">This site was not found.</Notice>;

  return <SiteForm key={site?.id ?? 'new'} site={site} project={project} sites={data.sites} lists={data.lists} />;
}

/** A place as the person typed it; whole numbers and decimals look as stored. */
const asText = (value: number | null | undefined) => (value === null || value === undefined ? '' : String(value));

function SiteForm({
  site,
  project,
  sites,
  lists,
}: {
  site?: Site;
  project: Project;
  sites: Site[];
  lists: VocabEntry[];
}) {
  const { access } = useAuth();
  const { data: lookup } = useLoad(loadZoneLookup);
  const [region, setRegion] = useState(site?.region ?? '');
  const [number, setNumber] = useState(asText(site?.number));
  const [ownCode, setOwnCode] = useState(site?.short_code ?? '');
  const [codeGmp, setCodeGmp] = useState(site?.code_gmp ?? '');
  const [name, setName] = useState(site?.name ?? '');
  const [nameGmp, setNameGmp] = useState(site?.name_gmp ?? '');
  const [iso2, setIso2] = useState(site?.iso2 ?? '');
  const [type, setType] = useState(site?.site_type ?? '');
  const [status, setStatus] = useState(site?.status ?? 'active');
  const [latitude, setLatitude] = useState(asText(site?.latitude));
  const [longitude, setLongitude] = useState(asText(site?.longitude));
  const [altitude, setAltitude] = useState(asText(site?.altitude_m));
  const [zone, setZone] = useState(site?.time_zone ?? '');
  const [notes, setNotes] = useState(site?.notes ?? '');
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // Entries that can be picked, plus the site's current one even if it has been retired.
  const pickable = (list: 'region' | 'site_type' | 'site_status', now?: string | null) =>
    listFor(lists, list, project.id).filter((v) => v.active || v.code === now);
  const regions = pickable('region', site?.region);
  const types = pickable('site_type', site?.site_type);
  const statuses = pickable('site_status', site?.status);
  const usesRegions = regions.length > 0;

  const next = usesRegions && region && region !== site?.region ? nextNumber(sites, project.id, region) : null;
  const siteNumber = number.trim() ? parseNumber(number) : next;
  const code = usesRegions
    ? region && siteNumber !== null && Number.isInteger(siteNumber) && siteNumber > 0 && shortCode(region, siteNumber)
    : ownCode;

  const country = findCountry(iso2);
  const lat = roundPlace(parseNumber(latitude));
  const lon = roundPlace(parseNumber(longitude));
  const guess =
    lookup && lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
      ? guessZone(lookup, lat, lon, country)
      : null;
  const { own, others } = zoneOptions(country);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const draft: SiteDraft = {
      project_id: project.id,
      region: region || null,
      number: usesRegions ? siteNumber : null,
      ...(usesRegions ? {} : { short_code: ownCode }),
      name: name.trim(),
      name_gmp: nameGmp.trim() || null,
      code_gmp: codeGmp.trim() || null,
      country: country?.name ?? '',
      iso2: country?.iso2 ?? null,
      iso3: country?.iso3 ?? null,
      latitude: lat,
      longitude: lon,
      altitude_m: parseNumber(altitude),
      site_type: type || null,
      status,
      time_zone: zone || guess?.zone || null,
      notes: notes.trim() || null,
    };
    const found = validateSite(draft, sites, { id: site?.id, usesRegions });
    setProblems(found);
    if (found.length) return window.scrollTo({ top: 0 });

    setBusy(true);
    try {
      const saved = site ? await updateSite(site, draft) : await createSite(draft);
      goTo(`#/site/${saved.id}`);
    } catch (err) {
      setProblems([siteError(err)]);
      setBusy(false);
      window.scrollTo({ top: 0 });
    }
  }

  const look = typeLook(type || null);
  return (
    <form className="hh-stack" onSubmit={onSubmit} noValidate>
      <div className="hh-title">
        <IconBadge icon={look.icon} tone={look.tone} />
        <h1>{site ? site.name : 'New site'}</h1>
        <div className="hh-row">
          <ButtonLink compact icon={X} href={site ? `#/site/${site.id}` : `#/p/${project.code}`}>
            Cancel
          </ButtonLink>
          <Button kind="primary" icon={Check} type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>
      {!canReview(access, 'sites') && (
        <Notice>Your changes show at once, marked as pending until an editor approves them.</Notice>
      )}
      {problems.length > 0 && (
        <Notice kind="error">
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Notice>
      )}

      <section className="hh-card hh-fields">
        {usesRegions && (
          <Picks legend="Region" name="region" entries={regions} value={region} onChange={setRegion} />
        )}
        {usesRegions ? (
          <div className="hh-field">
            <label htmlFor="sf-number">Number</label>
            <input
              id="sf-number"
              inputMode="numeric"
              autoComplete="off"
              placeholder={next ? String(next) : undefined}
              aria-describedby={site ? 'sf-number-hint' : undefined}
              value={number}
              onChange={(e) => setNumber(e.target.value)}
            />
            {site && (
              <span id="sf-number-hint" className="hh-field__hint">
                Changing the region or number changes the site code everywhere.
              </span>
            )}
          </div>
        ) : (
          <div className="hh-field">
            <label htmlFor="sf-code">Code</label>
            <input
              id="sf-code"
              className="hh-mono"
              autoComplete="off"
              value={ownCode}
              onChange={(e) => setOwnCode(e.target.value.toUpperCase().replace(/[\s_]+/g, '-'))}
            />
          </div>
        )}
        <div className="hh-field">
          <span className="hh-label">Site code</span>
          <span className="hh-mono st-code" aria-live="polite">
            {project.code}_{code || '…'}
          </span>
        </div>
        <div className="hh-field">
          <label htmlFor="sf-name">Name</label>
          <input id="sf-name" required autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="hh-field">
          <label htmlFor="sf-country">Country</label>
          <select id="sf-country" required value={iso2} onChange={(e) => setIso2(e.target.value)}>
            <option value="">Choose…</option>
            {COUNTRIES.map((c) => (
              <option key={c.iso2} value={c.iso2}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        {types.length > 0 && <Picks legend="Type" name="type" entries={types} value={type} onChange={setType} looks />}
        <div className="hh-field hh-fields__wide">
          <span className="hh-label">Status</span>
          <div className="hh-row">
            <Segmented
              label="Status"
              value={status}
              onChange={setStatus}
              options={statuses.map((s) => ({ value: s.code, label: s.label, tone: s.code === 'active' ? 'green' : 'stone' }))}
            />
          </div>
        </div>
      </section>

      <section className="hh-card hh-fields">
        <div className="hh-field">
          <label htmlFor="sf-latitude">Latitude</label>
          <input
            id="sf-latitude"
            autoComplete="off"
            placeholder="43.7800"
            aria-describedby="sf-place-hint"
            value={latitude}
            onChange={(e) => setLatitude(e.target.value)}
          />
          <span id="sf-place-hint" className="hh-field__hint">
            Decimal degrees. South and west are negative.
          </span>
        </div>
        <div className="hh-field">
          <label htmlFor="sf-longitude">Longitude</label>
          <input
            id="sf-longitude"
            autoComplete="off"
            placeholder="-79.4700"
            aria-describedby="sf-place-hint"
            value={longitude}
            onChange={(e) => setLongitude(e.target.value)}
          />
        </div>
        <div className="hh-field">
          <label htmlFor="sf-altitude">Altitude (m)</label>
          <input id="sf-altitude" autoComplete="off" value={altitude} onChange={(e) => setAltitude(e.target.value)} />
        </div>
        <div className="hh-field">
          <label htmlFor="sf-zone">Time zone</label>
          <select id="sf-zone" value={zone} onChange={(e) => setZone(e.target.value)}>
            <option value="">{guess ? `From the coordinates: ${guess.zone}` : 'From the coordinates'}</option>
            {own.length > 0 && (
              <optgroup label={country!.name}>
                {own.map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </optgroup>
            )}
            <optgroup label="All">
              {zone && !own.includes(zone) && !others.includes(zone) && <option>{zone}</option>}
              {others.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </optgroup>
          </select>
          {zone && guess && guess.zone !== zone && (
            <span className="hh-field__hint">The coordinates suggest {guess.zone}.</span>
          )}
        </div>
      </section>

      <section className="hh-card hh-fields">
        <div className="hh-field">
          <label htmlFor="sf-code-gmp">GMP code</label>
          <input
            id="sf-code-gmp"
            className="hh-mono"
            autoComplete="off"
            value={codeGmp}
            onChange={(e) => setCodeGmp(e.target.value)}
          />
        </div>
        <div className="hh-field">
          <label htmlFor="sf-name-gmp">GMP name</label>
          <input id="sf-name-gmp" autoComplete="off" value={nameGmp} onChange={(e) => setNameGmp(e.target.value)} />
        </div>
        <div className="hh-field hh-fields__wide">
          <label htmlFor="sf-notes">Notes</label>
          <textarea id="sf-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </section>
    </form>
  );
}

/** One of a list, as buttons (real radio buttons underneath). */
function Picks({
  legend,
  name,
  entries,
  value,
  onChange,
  looks,
}: {
  legend: string;
  name: string;
  entries: VocabEntry[];
  value: string;
  onChange: (code: string) => void;
  /** Show the icon of each site type. */
  looks?: boolean;
}) {
  return (
    <fieldset className="st-group hh-fields__wide">
      <legend className="hh-label">{legend}</legend>
      <div className="hh-row">
        {entries.map((v) => {
          const { icon: Icon, tone } = looks ? typeLook(v.code) : { icon: MapPin, tone: 'green' };
          return (
            <label key={v.code} className="hh-pick" data-tone={tone}>
              <input type="radio" name={name} value={v.code} checked={value === v.code} onChange={() => onChange(v.code)} />
              {looks && <Icon aria-hidden="true" />}
              <span className="hh-text">{v.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
