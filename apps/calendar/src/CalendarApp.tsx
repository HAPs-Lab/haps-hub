import { RequireAccess, useAuth } from 'core/auth';
import { AppShell, Notice, useHashRoute, type NavItem } from 'core/ui';
import { CalendarDays, Upload } from 'core/ui/icons';
import { CalendarImportPage } from './CalendarImportPage';
import { CalendarPage } from './CalendarPage';

export function CalendarApp() {
  return (
    <RequireAccess app="calendar" appName="GAPS Calendar">
      <SignedInCalendar />
    </RequireAccess>
  );
}

function SignedInCalendar() {
  const [, section = '', id = ''] = useHashRoute().split('/');
  const { access } = useAuth();
  const isAdmin = !!access?.is_admin;
  const importing = section === 'import';

  // Everyone else has a single page, so no tabs.
  const nav: NavItem[] = isAdmin
    ? [
        { href: '#/', label: 'Calendar', icon: CalendarDays, current: !importing },
        { href: '#/import', label: 'Import', icon: Upload, current: importing },
      ]
    : [];

  return (
    <AppShell app="calendar" appName="GAPS Calendar" nav={nav}>
      {!importing ? (
        // The Review page links to one entry or comment: the same page, opened there.
        <CalendarPage targetId={section === 'entry' || section === 'note' ? id : undefined} />
      ) : isAdmin ? (
        <CalendarImportPage />
      ) : (
        <Notice>Only the HAPs Hub admin can open this page.</Notice>
      )}
    </AppShell>
  );
}
