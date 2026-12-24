import { RequireAccess } from 'core/auth';
import { AppShell, Notice, useHashRoute } from 'core/ui';
import { Atom, ChartSpline, FlaskConical } from 'core/ui/icons';
import { ChemicalPage } from './pages/ChemicalPage';
import { ChemicalsPage } from './pages/ChemicalsPage';
import { CurveFormPage } from './pages/CurveFormPage';
import { CurvePage } from './pages/CurvePage';
import { CurvesPage } from './pages/CurvesPage';
import { StandardFormPage } from './pages/StandardFormPage';
import { StandardPage } from './pages/StandardPage';
import { StandardsPage } from './pages/StandardsPage';

export function StandardsApp() {
  return (
    <RequireAccess app="standards" appName="Standards">
      <SignedInStandards />
    </RequireAccess>
  );
}

function SignedInStandards() {
  const route = useHashRoute();
  const section = route.split('/')[1] ?? '';
  const chemicals = ['chemicals', 'chemical'].includes(section);
  return (
    <AppShell
      app="standards"
      appName="Standards"
      nav={[
        { href: '#/', label: 'Standards', icon: FlaskConical, current: ['', 'standard', 'new'].includes(section) },
        { href: '#/curves', label: 'Curves', icon: ChartSpline, current: ['curves', 'curve', 'new-curve'].includes(section) },
        { href: '#/chemicals', label: 'Chemicals', icon: Atom, current: chemicals },
      ]}
    >
      <Page route={route} />
    </AppShell>
  );
}

function Page({ route }: { route: string }) {
  const [, section = '', id = '', more] = route.split('/');
  switch (section) {
    case '':
      return <StandardsPage />;
    case 'new':
      // #/new/mix, #/new/dilution, #/new/later, #/new/dilution/<of>, #/new/copy/<of>
      return <StandardFormPage key={route} start={id} fromId={more} />;
    case 'standard':
      return more === 'edit' ? <StandardFormPage key={route} id={id} /> : <StandardPage key={id} id={id} />;
    case 'curves':
      return <CurvesPage />;
    case 'new-curve':
      // #/new-curve/existing, #/new-curve/calculate, #/new-curve/copy/<of>
      return <CurveFormPage key={route} start={id} fromId={more} />;
    case 'curve':
      return more === 'edit' ? <CurveFormPage key={route} id={id} /> : <CurvePage key={id} id={id} />;
    case 'chemicals':
      return <ChemicalsPage />;
    case 'chemical':
      return <ChemicalPage key={id} id={id} />;
    default:
      return (
        <Notice>
          This page does not exist. <a href="#/">See all standards</a>.
        </Notice>
      );
  }
}
