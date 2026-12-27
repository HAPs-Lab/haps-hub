import { RequireAccess } from 'core/auth';
import { AppShell, Notice, Skeleton, ToastProvider, useHashRoute } from 'core/ui';
import { Boxes, PackageCheck, TableProperties } from 'core/ui/icons';
import { BankContext } from './bank';
import { useBankState } from './bankState';
import { AddPage } from './pages/AddPage';
import { SamplePage } from './pages/SamplePage';
import { SamplesPage } from './pages/SamplesPage';
import { ShipmentsPage } from './pages/ShipmentsPage';
import { SitePage } from './pages/SitePage';
import { TablePage } from './pages/TablePage';

export function SampleBankApp() {
  return (
    <RequireAccess app="sample-bank" appName="Sample Bank">
      <ToastProvider>
        <SignedInBank />
      </ToastProvider>
    </RequireAccess>
  );
}

function SignedInBank() {
  const route = useHashRoute();
  const { bank, error } = useBankState();
  const section = route.split('/')[1] ?? '';
  return (
    <AppShell
      app="sample-bank"
      appName="Sample Bank"
      nav={[
        { href: '#/', label: 'Shipments', icon: PackageCheck, current: ['', 'site', 'add'].includes(section) },
        { href: '#/samples', label: 'Samples', icon: Boxes, current: ['samples', 'sample', 'event'].includes(section) },
        { href: '#/table', label: 'Table', icon: TableProperties, current: section === 'table' },
      ]}
    >
      {bank ? (
        <BankContext value={bank}>
          <Page route={route} />
        </BankContext>
      ) : error ? (
        <Notice kind="error">{error}</Notice>
      ) : (
        <Skeleton rows={6} label="Loading samples…" />
      )}
    </AppShell>
  );
}

function Page({ route }: { route: string }) {
  const [, section = '', id = '', year] = route.split('/');
  switch (section) {
    case '':
      return <ShipmentsPage />;
    case 'site':
      return <SitePage key={`${id}/${year}`} siteId={id} ofYear={Number(year) || undefined} />;
    case 'add':
      return <AddPage />;
    case 'samples':
      return <SamplesPage />;
    case 'table':
      return <TablePage />;
    case 'sample':
      return <SamplePage key={id} sampleId={id} />;
    case 'event':
      // Links from the Review page.
      return <SamplePage key={id} eventId={id} />;
    default:
      return (
        <Notice>
          This page does not exist. <a href="#/">See the shipments</a>.
        </Notice>
      );
  }
}
