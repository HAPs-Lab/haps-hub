import { useCallback, useEffect, useState } from 'react';
import { RequireAccess, useAuth } from 'core/auth';
import { countReviewQueue, reviewableApps } from 'core/data';
import { AppShell, useHashRoute, type NavItem } from 'core/ui';
import { LayoutGrid, ShieldCheck } from 'core/ui/icons';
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
  const mayReview = reviewableApps(access).length > 0;
  const [waiting, setWaiting] = useState(0);

  const countWaiting = useCallback(() => {
    // Only a hint on the tab: the Review page itself reports any problem.
    if (mayReview) countReviewQueue(reviewableApps(access)).then(setWaiting, () => undefined);
  }, [access, mayReview]);
  useEffect(countWaiting, [countWaiting, route]);

  const nav: NavItem[] = [{ href: '#/', label: 'Apps', icon: LayoutGrid, current: route === '/' }];
  if (mayReview) {
    nav.push({
      href: '#/review',
      label: 'Review',
      icon: ShieldCheck,
      current: route === '/review',
      count: waiting,
    });
  }

  let page = <HomePage />;
  if (route === '/account') page = <AccountPage />;
  else if (route === '/review' && mayReview) page = <ReviewPage onChange={countWaiting} />;

  return <AppShell nav={nav}>{page}</AppShell>;
}
