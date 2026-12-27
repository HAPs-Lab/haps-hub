/** Small pieces shared by the screens of the Sample Bank. */
import { useState, type ReactNode } from 'react';
import { useAuth } from 'core/auth';
import { canView, type SampleRow, type Site } from 'core/data';
import { appLook, Avatar, ButtonLink, Chip, IconBadge, IconButton, Popover, Segmented, recordUrl } from 'core/ui';
import { Check, ChevronLeft, ChevronRight, Clock, Mail, MapPin, Phone, Refrigerator, UserRound } from 'core/ui/icons';
import { useBank } from './bank';
import { formatPosition, shortName } from './logic';
import { samplerTone, STATUS_LOOKS } from './looks';

/**
 * A sample as a circle, because the samplers are round: colour and icon of its status,
 * its quarter, and a letter when there are several. Decorative: say its code next to it.
 */
export function Circle({ sample: s, big }: { sample: Pick<SampleRow, 'status' | 'kind' | 'quarter' | 'replicate'> & Partial<Pick<SampleRow, 'needs_review'>>; big?: boolean }) {
  const { icon: Icon, tone } = STATUS_LOOKS[s.status];
  return (
    <span className={`sb-dot${big ? ' sb-dot--big' : ''}`} data-tone={tone} data-status={s.status} aria-hidden="true">
      <Icon />
      <span>{shortName(s)}</span>
      {s.replicate && <span className="sb-dot__letter">{s.replicate}</span>}
      {s.needs_review && <Waiting />}
    </span>
  );
}

/** Mark on a circle: something waits for approval. */
export function Waiting() {
  return (
    <span className="sb-dot__wait">
      <Clock />
    </span>
  );
}

export function SamplerPill({ sampler }: { sampler: string }) {
  return (
    <span className="sb-sampler" data-tone={samplerTone(sampler)}>
      {sampler}
    </span>
  );
}

export function StatusChip({ status }: { status: SampleRow['status'] }) {
  const { label, tone, icon } = STATUS_LOOKS[status];
  return (
    <Chip tone={tone} icon={icon}>
      {label}
    </Chip>
  );
}

/** A tick box that knows whether Shift was held, for choosing a whole stretch of a list. */
export function Tick({ label, checked, mixed, onTick }: { label: string; checked: boolean; mixed?: boolean; onTick: (shift: boolean) => void }) {
  return (
    <label className="sb-tick">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = !!mixed && !checked;
        }}
        onChange={(e) => onTick((e.nativeEvent as MouseEvent).shiftKey)}
      />
      <Check aria-hidden="true" />
    </label>
  );
}

/** A freezer, chosen from all of them in a small window. */
export function FreezerField({ value, onChange, compact, missing, disabled }: { value: string | null; onChange: (place: string) => void; compact?: boolean; missing?: boolean; disabled?: boolean }) {
  const { places, placeName } = useBank();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <button
        type="button"
        className={`hh-value${compact ? ' hh-value--compact sb-freezer' : ''}`}
        data-empty={!value || undefined}
        data-missing={(missing && !value) || undefined}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={!!anchor}
        aria-label={`Freezer: ${value ? placeName(value) : 'not entered'}`}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
      >
        <Refrigerator aria-hidden="true" />
        {value ? <strong>{value}</strong> : !compact && <span>Choose</span>}
      </button>
      {anchor && (
        <Popover anchor={anchor} label="Freezer" onClose={() => setAnchor(null)}>
          <strong>Freezer</strong>
          <div className="sb-places">
            {places
              .filter((p) => p.active || p.code === value)
              .map((p) => (
                <button
                  key={p.code}
                  type="button"
                  aria-pressed={p.code === value}
                  aria-label={p.label}
                  data-autofocus={p.code === value || undefined}
                  onClick={() => {
                    setAnchor(null);
                    if (p.code !== value) onChange(p.code);
                  }}
                >
                  {p.code}
                </button>
              ))}
          </div>
        </Popover>
      )}
    </>
  );
}

function InfoButton({ icon, label, children }: { icon: typeof MapPin; label: string; children: ReactNode }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <IconButton small icon={icon} label={label} className="hh-button--bare" aria-expanded={!!anchor} onClick={(e) => setAnchor(anchor ? null : e.currentTarget)} />
      {anchor && (
        <Popover anchor={anchor} label={label} onClose={() => setAnchor(null)}>
          {children}
        </Popover>
      )}
    </>
  );
}

/** A button to a record in another app; nothing for people who cannot open that app. */
function OpenIn({ app, name, table, id }: { app: string; name: string; table: string; id: string }) {
  const { access } = useAuth();
  const { icon, tone } = appLook(app);
  const url = recordUrl(table, id);
  if (!url || !canView(access, app)) return null;
  return (
    <div className="hh-row">
      <ButtonLink small kind="soft" tone={tone} icon={icon} href={url}>
        Open in {name}
      </ButtonLink>
    </div>
  );
}

/** Who looks after a site, and where it is: two icons that open a small window. */
export function SiteInfo({ site }: { site: Site }) {
  const { contactsOf, siteTypeName } = useBank();
  const contacts = contactsOf(site.id);
  const more = <OpenIn app="sites" name="Sampling Sites" table="sites" id={site.id} />;
  const facts: [string, string][] = [
    ...(site.latitude !== null && site.longitude !== null ? [['Coordinates', formatPosition(site.latitude, site.longitude)] as [string, string]] : []),
    ...(site.altitude_m !== null ? [['Altitude', `${site.altitude_m.toLocaleString('en')} m`] as [string, string]] : []),
    ...(site.site_type ? [['Type', siteTypeName(site)] as [string, string]] : []),
    ...(site.time_zone ? [['Time zone', site.time_zone.replaceAll('_', ' ')] as [string, string]] : []),
  ];
  return (
    <>
      <InfoButton icon={UserRound} label={`Contact of ${site.short_code}`}>
        <Contacts code={site.short_code} contacts={contacts} />
        {/* Where a contact is added. */}
        {!contacts.length && more}
      </InfoButton>
      <InfoButton icon={MapPin} label={`Where ${site.short_code} is`}>
        <div className="sb-info">
          <IconBadge icon={MapPin} tone="green" />
          <div>
            <strong>{site.name}</strong>
            <p className="hh-meta">
              {site.site_code} · {site.country}
            </p>
          </div>
        </div>
        <dl className="sb-facts">
          {facts.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {more}
      </InfoButton>
    </>
  );
}

function Contacts({ code, contacts }: { code: string; contacts: { id: string; full_name: string; initials: string | null; phone: string | null; email: string | null }[] }) {
  if (!contacts.length) return <p className="hh-muted">No contact entered for {code} yet.</p>;
  return contacts.map((p) => (
    <div key={p.id} className="hh-stack sb-contact">
      <div className="sb-info">
        <Avatar name={p.full_name} initials={p.initials} tone="orange" />
        <strong>{p.full_name}</strong>
      </div>
      {p.phone && (
        <a href={`tel:${p.phone.replace(/[^+\d]/g, '')}`}>
          <Phone aria-hidden="true" /> {p.phone}
        </a>
      )}
      {p.email && (
        <a href={`mailto:${p.email}`}>
          <Mail aria-hidden="true" /> {p.email}
        </a>
      )}
      {!p.phone && !p.email && <p className="hh-meta">No phone or email entered.</p>}
      <OpenIn app="people" name="People" table="people" id={p.id} />
    </div>
  ));
}

export function YearStepper({ year, onChange }: { year: number; onChange: (year: number) => void }) {
  return (
    <span className="sb-year">
      <IconButton icon={ChevronLeft} label="Year before" className="hh-button--bare" onClick={() => onChange(year - 1)} />
      <strong aria-live="polite">{year}</strong>
      <IconButton icon={ChevronRight} label="Next year" className="hh-button--bare" onClick={() => onChange(year + 1)} />
    </span>
  );
}

/** Network, year and sampler. `samplers` are the ones there are to choose from. */
export function ScopeBar({ samplers, children }: { samplers: string[]; children?: ReactNode }) {
  const { projects, scope, setScope } = useBank();
  return (
    <div className="sb-bar">
      <Segmented
        label="Network"
        value={scope.projectId}
        onChange={(projectId) => setScope({ projectId, sampler: '' })}
        options={projects.filter((p) => p.active || p.id === scope.projectId).map((p) => ({ value: p.id, label: p.code, tone: 'blue' }))}
      />
      <YearStepper year={scope.year} onChange={(year) => setScope({ year, sampler: '' })} />
      {samplers.length > 0 && (
        // The same with a single sampler, which is then simply the chosen one.
        <Segmented
          tinted
          label="Sampler"
          value={samplers.length > 1 ? scope.sampler : samplers[0]!}
          onChange={(sampler) => setScope({ sampler })}
          options={[...(samplers.length > 1 ? [{ value: '', label: 'All' }] : []), ...samplers.map((s) => ({ value: s, label: s, tone: samplerTone(s) }))]}
        />
      )}
      {children}
    </div>
  );
}
