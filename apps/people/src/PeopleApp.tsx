import { RequireAccess, useAuth } from 'core/auth';
import { AppShell, Notice, useHashRoute, type NavItem } from 'core/ui';
import { PeopleListPage } from './pages/PeopleListPage';
import { PersonPage } from './pages/PersonPage';
import { PersonFormPage } from './pages/PersonFormPage';
import { AccessPage } from './pages/AccessPage';
import { ListsPage } from './pages/ListsPage';
import { AdminPage } from './pages/AdminPage';

/** The Hub landing page: next to this app on the site, its own server while developing. */
const HUB_HREF = import.meta.env.DEV ? 'http://localhost:5173/' : '/haps-hub/';

export function PeopleApp() {
  return (
    <RequireAccess app="people" appName="People">
      <SignedInPeople />
    </RequireAccess>
  );
}

function SignedInPeople() {
  const route = useHashRoute();
  const { access } = useAuth();
  const isAdmin = !!access?.is_admin;

  const section = route.split('/')[1] ?? '';
  const nav: NavItem[] = [
    { href: '#/', label: 'People', current: section === '' || section === 'person' || section === 'new' },
    { href: '#/access', label: 'Access', current: section === 'access' },
  ];
  if (isAdmin) {
    nav.push({ href: '#/lists', label: 'Lists', current: section === 'lists' });
    nav.push({ href: '#/admin', label: 'Logins and admin', current: section === 'admin' });
  }

  return (
    <AppShell appName="People" hubHref={HUB_HREF} nav={nav}>
      <Page route={route} isAdmin={isAdmin} />
    </AppShell>
  );
}

function Page({ route, isAdmin }: { route: string; isAdmin: boolean }) {
  const person = route.match(/^\/person\/([0-9a-f-]{36})(\/edit)?$/);
  if (person) {
    return person[2] ? <PersonFormPage personId={person[1]!} /> : <PersonPage personId={person[1]!} />;
  }
  switch (route) {
    case '/':
      return <PeopleListPage />;
    case '/new':
      return <PersonFormPage />;
    case '/access':
      return <AccessPage />;
    case '/lists':
      return isAdmin ? <ListsPage /> : <AdminOnly />;
    case '/admin':
      return isAdmin ? <AdminPage /> : <AdminOnly />;
    default:
      return (
        <Notice>
          This page does not exist. <a href="#/">Back to the people list</a>.
        </Notice>
      );
  }
}

function AdminOnly() {
  return <Notice>Only the HAPs Hub admin can open this page.</Notice>;
}
