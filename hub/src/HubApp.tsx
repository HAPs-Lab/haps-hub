import { RequireAccess, useAuth } from 'core/auth';
import { AppShell, useHashRoute, type NavItem } from 'core/ui';
import { HomePage } from './pages/HomePage';
import { AccountPage } from './pages/AccountPage';
import { ReviewPage } from './pages/ReviewPage';

export function HubApp() {
  return (
    <RequireAccess app={null} appName="HAPs Hub">
      <SignedInHub />
    </RequireAccess>
  );
}

function SignedInHub() {
  const route = useHashRoute();
  const { access } = useAuth();
  const nav: NavItem[] = [
    { href: '#/', label: 'Apps', current: route === '/' },
    { href: '#/account', label: 'My account', current: route === '/account' },
  ];
  if (access?.is_admin) {
    nav.push({ href: '#/review', label: 'Review', current: route === '/review' });
  }

  let page = <HomePage />;
  if (route === '/account') page = <AccountPage />;
  else if (route === '/review' && access?.is_admin) page = <ReviewPage />;

  return (
    <AppShell hubHref="#/" nav={nav}>
      {page}
    </AppShell>
  );
}
