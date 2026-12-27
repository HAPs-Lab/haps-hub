import { RequireAccess, useAuth } from 'core/auth';
import { canReview } from 'core/data';
import { AppShell, Notice, useHashRoute, type NavItem } from 'core/ui';
import { KeyRound, ShieldCheck, Tags, Users } from 'core/ui/icons';
import { PeopleListPage } from './pages/PeopleListPage';
import { PersonPage } from './pages/PersonPage';
import { PersonFormPage } from './pages/PersonFormPage';
import { AccessPage } from './pages/AccessPage';
import { ListsPage } from './pages/ListsPage';
import { AdminPage } from './pages/AdminPage';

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
  const isEditor = canReview(access, 'people');

  const section = route.split('/')[1] ?? '';
  const nav: NavItem[] = [
    { href: '#/', label: 'People', icon: Users, current: ['', 'person', 'new'].includes(section) },
  ];
  if (isEditor) nav.push({ href: '#/access', label: 'Access', icon: ShieldCheck, current: section === 'access' });
  if (isAdmin) {
    nav.push({ href: '#/lists', label: 'Lists', icon: Tags, current: section === 'lists' });
    nav.push({ href: '#/admin', label: 'Logins', icon: KeyRound, current: section === 'admin' });
  }

  return (
    <AppShell app="people" appName="People" nav={nav}>
      <Page route={route} isAdmin={isAdmin} isEditor={isEditor} />
    </AppShell>
  );
}

function Page({ route, isAdmin, isEditor }: { route: string; isAdmin: boolean; isEditor: boolean }) {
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
      return isEditor ? <AccessPage /> : <Notice>Only People editors and the HAPs Hub admin can see this page.</Notice>;
    case '/lists':
      return isAdmin ? <ListsPage /> : <AdminOnly />;
    case '/admin':
      return isAdmin ? <AdminPage /> : <AdminOnly />;
    default:
      return (
        <Notice>
          This page does not exist. <a href="#/">See everyone</a>.
        </Notice>
      );
  }
}

function AdminOnly() {
  return <Notice>Only the HAPs Hub admin can open this page.</Notice>;
}
