import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, fetchPeopleWithDetails, type PersonWithDetails, type Site, type SiteContact } from 'core/data';
import {
  Avatar,
  BackLink,
  Button,
  ButtonLink,
  Chip,
  Disclosure,
  HistoryPanel,
  IconBadge,
  IconButton,
  Notice,
  OpenIn,
  PendingBar,
  PendingChip,
  Skeleton,
  useConfirm,
  type Tone,
} from 'core/ui';
import {
  ArrowUpRight,
  Clock,
  Flag,
  Globe2,
  History,
  Mail,
  MapPin,
  MoveVertical,
  Pencil,
  Phone,
  StickyNote,
  Tags,
  Trash2,
  UserPlus,
  type LucideIcon,
} from 'core/ui/icons';
import { deleteSite, fetchContacts } from '../data';
import { typeLook, useLoad, useSites } from '../hooks';
import { formatPosition, labelOf, listFor, siteError } from '../logic';
import { WorldMap } from '../map/WorldMap';
import { goTo } from '../nav';
import { localTime } from '../place';
import { AddContactDialog, EditContactDialog } from './ContactDialogs';

export function SitePage({
  siteId,
  openContact,
  onSite,
}: {
  siteId: string;
  /** Start with this contact open (links from the Review page). */
  openContact?: string;
  onSite: (projectId: string) => void;
}) {
  const { access } = useAuth();
  const { data, error, reload } = useSites();
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDialog, confirm] = useConfirm();
  const site = data?.sites.find((s) => s.id === siteId);
  const projectId = site?.project_id;

  useEffect(() => {
    if (projectId) onSite(projectId);
  }, [projectId, onSite]);

  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={3} />;
  if (!site) {
    return (
      <Notice kind="error">
        This site was not found. <a href="#/">See all sites</a>.
      </Notice>
    );
  }

  const project = data.projects.find((p) => p.id === site.project_id);
  const list = `#/p/${project?.code ?? ''}`;
  const look = typeLook(site.site_type);
  const label = (name: 'region' | 'site_type' | 'site_status', code: string | null) =>
    labelOf(listFor(data.lists, name, site.project_id), code);
  const now = site.time_zone && localTime(site.time_zone);
  const { latitude, longitude } = site;
  const placed = latitude !== null && longitude !== null;

  async function onDelete(s: Site) {
    const ok = await confirm({
      title: `Delete ${s.site_code}?`,
      text: 'Only for sites added by mistake; its contacts go with it. If the site has stopped, edit it and set it to Inactive instead.',
      action: 'Delete',
      icon: Trash2,
    });
    if (!ok) return;
    try {
      await deleteSite(s.id);
      goTo(list);
    } catch (e) {
      setActionError(siteError(e));
    }
  }

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <BackLink href={list} label={`All ${project?.code ?? ''} sites`} />
        <IconBadge icon={look.icon} tone={look.tone} look={site.status === 'active' ? 'full' : 'soft'} />
        <h1>{site.name}</h1>
        <div className="hh-row">
          {access?.is_admin && <IconButton icon={Trash2} label="Delete" tone="red" onClick={() => void onDelete(site)} />}
          <OpenIn small={false} app="sample-bank" page="site_samples" id={site.id} label="Samples" />
          {canEdit(access, 'sites') && (
            <ButtonLink kind="primary" icon={Pencil} href={`#/site/${site.id}/edit`}>
              Edit
            </ButtonLink>
          )}
        </div>
      </div>
      {site.needs_review && (
        <PendingBar
          key={site.updated_at}
          app="sites"
          table="sites"
          recordId={site.id}
          name={site.site_code}
          onDone={(removed) => (removed ? goTo(list) : reload())}
        />
      )}
      {actionError && <Notice kind="error">{actionError}</Notice>}

      <section className="hh-card">
        <ul className="hh-facts">
          <Fact icon={Tags} tone="green">
            <span className="hh-mono">{site.site_code}</span>
            {site.code_gmp && <span className="hh-meta hh-mono"> {site.code_gmp}</span>}
          </Fact>
          <Fact icon={Globe2} tone="coral">
            {site.country}
            {site.region && <span className="hh-meta"> {label('region', site.region)}</span>}
          </Fact>
          {site.site_type && (
            <Fact icon={look.icon} tone={look.tone}>
              {label('site_type', site.site_type)}
            </Fact>
          )}
          <Fact icon={Flag} tone={site.status === 'active' ? 'green' : 'stone'}>
            {label('site_status', site.status)}
          </Fact>
          {site.altitude_m !== null && (
            <Fact icon={MoveVertical} tone="violet">
              {site.altitude_m.toLocaleString('en')} m
            </Fact>
          )}
          {site.time_zone && (
            <Fact icon={Clock} tone="blue">
              {now ? `${now} now` : site.time_zone}
              {now && <span className="hh-meta"> {site.time_zone}</span>}
            </Fact>
          )}
          {site.name_gmp && site.name_gmp !== site.name && (
            <Fact icon={MapPin} tone="amber">
              {site.name_gmp} <span className="hh-meta">GMP name</span>
            </Fact>
          )}
          {site.notes && (
            <Fact icon={StickyNote} tone="amber">
              {site.notes}
            </Fact>
          )}
        </ul>
      </section>

      {placed && (
        <section className="hh-card hh-stack">
          <WorldMap
            key={`${latitude},${longitude}`}
            still
            points={[{ id: site.id, latitude, longitude, label: site.name, tone: look.tone, hollow: site.status !== 'active' }]}
          />
          <div className="hh-row">
            <span className="hh-grow hh-mono hh-small">{formatPosition(latitude, longitude)}</span>
            <ButtonLink
              small
              newTab
              icon={ArrowUpRight}
              href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=12/${latitude}/${longitude}`}
            >
              Street map
            </ButtonLink>
          </div>
        </section>
      )}

      <Contacts site={site} openContact={openContact} />

      <Disclosure title="History" icon={History} tone="stone">
        {/* Remounted after a save, so it always includes the latest change. */}
        <HistoryPanel key={site.updated_at} app="sites" table="sites" recordId={site.id} onRestored={reload} />
      </Disclosure>
      {confirmDialog}
    </div>
  );
}

function Fact({ icon, tone, children }: { icon: LucideIcon; tone: Tone; children: ReactNode }) {
  return (
    <li>
      <IconBadge icon={icon} tone={tone} look="soft" />
      <span>{children}</span>
    </li>
  );
}

const byCurrent = (a: SiteContact, b: SiteContact) => Number(!!a.ended_on) - Number(!!b.ended_on);

function Contacts({ site, openContact }: { site: Site; openContact?: string }) {
  const { access } = useAuth();
  const load = useCallback(async () => {
    const [contacts, people] = await Promise.all([fetchContacts(site.id), fetchPeopleWithDetails()]);
    return { contacts: contacts.sort(byCurrent), people };
  }, [site.id]);
  const { data, error, reload } = useLoad(load);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(openContact ?? null);
  const open = data?.contacts.find((c) => c.id === openId);
  const personOf = (c: SiteContact) => data?.people.find((p) => p.id === c.person_id);

  return (
    <section className="hh-card hh-stack">
      <div className="hh-row">
        <h2 className="hh-grow">Contacts</h2>
        {canEdit(access, 'sites') && (
          <Button small kind="soft" icon={UserPlus} onClick={() => setAdding(true)}>
            Add
          </Button>
        )}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <Skeleton rows={1} />}
      {data?.contacts.length === 0 && <p className="hh-muted">Nobody yet.</p>}
      {!!data?.contacts.length && (
        <ul className="hh-plain st-rows">
          {data.contacts.map((c) => (
            <ContactRow key={c.id} contact={c} person={personOf(c)} onOpen={() => setOpenId(c.id)} />
          ))}
        </ul>
      )}
      <AddContactDialog
        open={adding}
        siteId={site.id}
        people={data?.people ?? []}
        current={data?.contacts.filter((c) => !c.ended_on).map((c) => c.person_id) ?? []}
        onClose={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          reload();
        }}
      />
      <EditContactDialog
        contact={open ?? null}
        person={open && personOf(open)}
        name={(open && personOf(open)?.full_name) ?? 'Contact'}
        onClose={() => setOpenId(null)}
        onSaved={() => {
          setOpenId(null);
          reload();
        }}
      />
    </section>
  );
}

function ContactRow({ contact, person, onOpen }: { contact: SiteContact; person?: PersonWithDetails; onOpen: () => void }) {
  const { access } = useAuth();
  const name = person?.full_name ?? 'Unknown person';
  const past = !!contact.ended_on;
  const dates = [contact.started_on && `from ${contact.started_on}`, contact.ended_on && `until ${contact.ended_on}`];
  const meta = [person?.affiliation, person?.phone, ...dates].filter(Boolean).join(' · ');
  return (
    <li className={`hh-head${past ? ' st-past' : ''}`}>
      <Avatar name={name} initials={person?.initials} tone="green" quiet={past} />
      <div className="hh-head__text">
        <div className="hh-row">
          {name}
          <PendingChip pending={contact.needs_review || !!person?.needs_review} />
          {past && <Chip>Past</Chip>}
        </div>
        {meta && <p className="hh-meta">{meta}</p>}
      </div>
      <div className="hh-row">
        {!past && person?.phone && (
          <a
            className="hh-button hh-button--plain hh-button--icon"
            href={`tel:${person.phone.replace(/[^\d+]/g, '')}`}
            aria-label={`Call ${name}`}
            title={`Call ${name}`}
          >
            <Phone aria-hidden="true" />
          </a>
        )}
        {!past && person?.email && (
          <a
            className="hh-button hh-button--plain hh-button--icon"
            href={`mailto:${person.email}`}
            aria-label={`Write to ${name}`}
            title={`Write to ${name}`}
          >
            <Mail aria-hidden="true" />
          </a>
        )}
        {person && <OpenIn iconOnly app="people" page="people" id={person.id} label={`Open ${name} in People`} />}
        <IconButton icon={canEdit(access, 'sites') ? Pencil : History} label={`Details of ${name}`} onClick={onOpen} />
      </div>
    </li>
  );
}
