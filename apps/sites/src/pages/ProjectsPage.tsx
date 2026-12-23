import { useCallback, useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, type Person, type Project } from 'core/data';
import {
  Button,
  ButtonLink,
  Chip,
  Dialog,
  Disclosure,
  HistoryPanel,
  IconBadge,
  List,
  ListItem,
  Notice,
  PendingBar,
  PendingChip,
  Segmented,
  Skeleton,
  Switch,
} from 'core/ui';
import { FolderKanban, Globe2, History, MapPin, Plus, Tags } from 'core/ui/icons';
import { copyLists, createProject, fetchPeople, updateProject, type ProjectDraft } from '../data';
import { useLoad, useSites } from '../hooks';
import { listFor, siteError } from '../logic';
import { goTo } from '../nav';

/** Networks and projects: each has its own tab, codes, regions and site types. */
export function ProjectsPage({ openId, onChange }: { openId?: string; onChange: () => void }) {
  const { access } = useAuth();
  const { data, error, reload } = useSites();
  const { data: people } = useLoad(fetchPeople);
  const mayEdit = canEdit(access, 'sites');
  const project = data?.projects.find((p) => p.id === openId);
  const adding = openId === 'new' && mayEdit;
  const close = useCallback(() => goTo('#/projects'), []);

  function done() {
    reload();
    onChange();
    close();
  }

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Projects</h1>
        {mayEdit && (
          <ButtonLink kind="primary" icon={Plus} href="#/project/new">
            Add
          </ButtonLink>
        )}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <Skeleton rows={2} />}
      {data && openId && openId !== 'new' && !project && <Notice kind="error">This project was not found.</Notice>}
      <List label="Projects">
        {data?.projects.map((p) => {
          const n = data.sites.filter((s) => s.project_id === p.id).length;
          return (
            <ListItem
              key={p.id}
              href={`#/project/${p.id}`}
              faded={!p.active}
              lead={<IconBadge icon={p.kind === 'network' ? Globe2 : FolderKanban} look={p.active ? 'full' : 'soft'} />}
              title={p.code}
              meta={p.name}
              trail={
                <>
                  <PendingChip pending={p.needs_review} />
                  {!p.active && <Chip>Ended</Chip>}
                  <Chip>
                    {n} {n === 1 ? 'site' : 'sites'}
                  </Chip>
                </>
              }
            />
          );
        })}
      </List>
      <Dialog open={!!project || adding} onClose={close} title={project?.code ?? 'New project'} icon={FolderKanban}>
        {data && (project || adding) && (
          <ProjectForm
            key={project?.updated_at ?? 'new'}
            project={project}
            hasSites={data.sites.some((s) => s.project_id === project?.id)}
            people={people ?? []}
            mayEdit={mayEdit}
            onDone={done}
          >
            {project && access?.is_admin && listFor(data.lists, 'region', project.id).length === 0 && (
              <CopyLists data={data} project={project} onDone={done} />
            )}
          </ProjectForm>
        )}
      </Dialog>
    </div>
  );
}

function ProjectForm({
  project,
  hasSites,
  people,
  mayEdit,
  onDone,
  children,
}: {
  project?: Project;
  hasSites: boolean;
  people: Person[];
  mayEdit: boolean;
  onDone: () => void;
  children?: ReactNode;
}) {
  const [code, setCode] = useState(project?.code ?? '');
  const [name, setName] = useState(project?.name ?? '');
  const [kind, setKind] = useState<Project['kind']>(project?.kind ?? 'project');
  const [startYear, setStartYear] = useState(project?.start_year ? String(project.start_year) : '');
  const [lead, setLead] = useState(project?.lead_person_id ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [active, setActive] = useState(project?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const year = startYear.trim() ? Number(startYear) : null;
    if (!/^[A-Z0-9][A-Z0-9-]*$/.test(code)) return setError('The code can have capital letters, digits and hyphens.');
    if (!name.trim()) return setError('Enter a name.');
    if (year !== null && !(Number.isInteger(year) && year >= 1950 && year <= 2100)) {
      return setError('The first year must be from 1950 to 2100.');
    }
    const draft: ProjectDraft = {
      code,
      name: name.trim(),
      kind,
      start_year: year,
      lead_person_id: lead || null,
      description: description.trim() || null,
      active,
    };
    setBusy(true);
    setError(null);
    try {
      await (project ? updateProject(project, draft) : createProject(draft));
      onDone();
    } catch (err) {
      setError(siteError(err));
      setBusy(false);
    }
  }

  return (
    <>
      {project?.needs_review && (
        <PendingBar app="sites" table="projects" recordId={project.id} name={project.code} onDone={onDone} />
      )}
      <form className="hh-stack" onSubmit={onSubmit} noValidate>
        <div className="hh-field">
          <label htmlFor="pj-code">Code</label>
          <input
            id="pj-code"
            className="hh-mono"
            autoComplete="off"
            aria-describedby="pj-code-hint"
            disabled={!mayEdit || hasSites}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[\s_]+/g, '-'))}
          />
          <span id="pj-code-hint" className="hh-field__hint">
            {hasSites ? 'Cannot change: its site codes start with it.' : 'Every site and sample code starts with it, like GAPS.'}
          </span>
        </div>
        <div className="hh-field">
          <label htmlFor="pj-name">Name</label>
          <input id="pj-name" autoComplete="off" disabled={!mayEdit} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="hh-row">
          <Segmented
            label="Kind"
            value={kind}
            disabled={!mayEdit}
            onChange={setKind}
            options={[
              { value: 'network', label: 'Network', icon: Globe2, tone: 'green' },
              { value: 'project', label: 'Project', icon: FolderKanban, tone: 'green' },
            ]}
          />
        </div>
        <div className="hh-field">
          <label htmlFor="pj-year">First year</label>
          <input
            id="pj-year"
            inputMode="numeric"
            autoComplete="off"
            disabled={!mayEdit}
            value={startYear}
            onChange={(e) => setStartYear(e.target.value)}
          />
        </div>
        <div className="hh-field">
          <label htmlFor="pj-lead">Lead</label>
          <select id="pj-lead" disabled={!mayEdit} value={lead} onChange={(e) => setLead(e.target.value)}>
            <option value="">Nobody</option>
            {people
              .filter((p) => p.id === lead || (p.active && p.kind !== 'site_contact'))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
          </select>
        </div>
        <div className="hh-field">
          <label htmlFor="pj-description">Description</label>
          <textarea
            id="pj-description"
            rows={2}
            disabled={!mayEdit}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        {project && (
          <Switch label="Active" hint="Off when it has ended: its tab goes away, its sites stay." disabled={!mayEdit} checked={active} onChange={setActive} />
        )}
        {error && <Notice kind="error">{error}</Notice>}
        <div className="hh-row hh-row--end">
          {project && (
            <ButtonLink icon={MapPin} href={`#/p/${project.code}`}>
              See sites
            </ButtonLink>
          )}
          {mayEdit && (
            <Button kind="primary" type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          )}
        </div>
      </form>
      {children}
      {project && (
        <Disclosure title="History" icon={History} tone="stone">
          <HistoryPanel app="sites" table="projects" recordId={project.id} onRestored={onDone} />
        </Disclosure>
      )}
    </>
  );
}

/** Admin only: a new project starts without regions and types; this copies those of the first network. */
function CopyLists({
  data,
  project,
  onDone,
}: {
  data: NonNullable<ReturnType<typeof useSites>['data']>;
  project: Project;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const source = data.projects.find((p) => p.id !== project.id && listFor(data.lists, 'region', p.id).length > 0);
  // Site codes would change from typed ones to region and number, so only before the first site.
  if (!source || data.sites.some((s) => s.project_id === project.id)) return null;
  const has = new Set(listFor(data.lists, 'site_type', project.id).map((v) => v.code));
  const entries = [
    ...listFor(data.lists, 'region', source.id),
    ...listFor(data.lists, 'site_type', source.id).filter((v) => !has.has(v.code)),
  ].filter((v) => v.active);

  async function copy() {
    setBusy(true);
    setError(null);
    try {
      await copyLists(entries, project.id);
      onDone();
    } catch (e) {
      setError(siteError(e));
      setBusy(false);
    }
  }

  return (
    <div className="hh-stack">
      <Button kind="soft" icon={Tags} disabled={busy} onClick={() => void copy()}>
        Use the regions and types of {source.code}
      </Button>
      {error && <Notice kind="error">{error}</Notice>}
    </div>
  );
}
