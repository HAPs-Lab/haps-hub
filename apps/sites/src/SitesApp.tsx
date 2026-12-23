import { useState } from 'react';
import { RequireAccess, useAuth } from 'core/auth';
import { AppShell, Notice, Skeleton, useHashRoute, type NavItem } from 'core/ui';
import { FolderKanban, Globe2, Upload } from 'core/ui/icons';
import type { Project } from 'core/data';
import { fetchProjects } from './data';
import { useLoad } from './hooks';
import { ContactPage } from './pages/ContactPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { SiteFormPage } from './pages/SiteFormPage';
import { SiteImportPage } from './pages/SiteImportPage';
import { SitePage } from './pages/SitePage';
import { SitesPage } from './pages/SitesPage';

export function SitesApp() {
  return (
    <RequireAccess app="sites" appName="Sampling Sites">
      <SignedInSites />
    </RequireAccess>
  );
}

function SignedInSites() {
  const route = useHashRoute();
  const { access } = useAuth();
  const isAdmin = !!access?.is_admin;
  const { data: projects, error, reload } = useLoad(fetchProjects);
  // The project of the site on screen, so that its tab stays marked.
  const [siteProject, setSiteProject] = useState<string | null>(null);

  const [, section = '', name = ''] = route.split('/');
  const active = projects?.filter((p) => p.active) ?? [];
  const chosen =
    section === 'p' || section === 'new' ? projects?.find((p) => p.code === decodeURIComponent(name)) : active[0];
  const marked = ['site', 'contact'].includes(section) ? siteProject : ['', 'p', 'new'].includes(section) ? chosen?.id : null;

  const nav: NavItem[] = [
    ...active.map((p) => ({
      href: `#/p/${p.code}`,
      label: p.code,
      icon: p.kind === 'network' ? Globe2 : FolderKanban,
      current: p.id === marked,
    })),
    { href: '#/projects', label: 'Projects', icon: FolderKanban, current: ['projects', 'project'].includes(section) },
  ];
  if (isAdmin) nav.push({ href: '#/import', label: 'Import', icon: Upload, current: section === 'import' });

  return (
    <AppShell app="sites" appName="Sampling Sites" nav={nav}>
      {error && !projects ? (
        <Notice kind="error">{error}</Notice>
      ) : !projects ? (
        <Skeleton />
      ) : (
        <Page route={route} project={chosen} isAdmin={isAdmin} onSite={setSiteProject} onProjects={reload} />
      )}
    </AppShell>
  );
}

function Page({
  route,
  project,
  isAdmin,
  onSite,
  onProjects,
}: {
  route: string;
  project?: Project;
  isAdmin: boolean;
  onSite: (projectId: string) => void;
  onProjects: () => void;
}) {
  const [, section = '', id = '', more] = route.split('/');
  switch (section) {
    case '':
    case 'p':
      return project ? <SitesPage key={project.id} project={project} /> : <NotFound />;
    case 'new':
      return project ? <SiteFormPage projectId={project.id} /> : <NotFound />;
    case 'site':
      return more === 'edit' ? <SiteFormPage siteId={id} onSite={onSite} /> : <SitePage siteId={id} onSite={onSite} />;
    case 'contact':
      return <ContactPage contactId={id} onSite={onSite} />;
    case 'projects':
      return <ProjectsPage onChange={onProjects} />;
    case 'project':
      return <ProjectsPage openId={id} onChange={onProjects} />;
    case 'import':
      return isAdmin ? <SiteImportPage /> : <Notice>Only the HAPs Hub admin can open this page.</Notice>;
    default:
      return <NotFound />;
  }
}

function NotFound() {
  return (
    <Notice>
      This page does not exist. <a href="#/">See all sites</a>.
    </Notice>
  );
}
