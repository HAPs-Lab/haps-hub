import type { ReactNode } from 'react';
import { useAuth } from '../auth/context';

const REPO = 'https://github.com/HAPs-Lab/haps-hub';

export interface NavItem {
  href: string;
  label: string;
  current?: boolean;
}

/**
 * Shared header and footer. The footer shows the app's version and links to its
 * release notes ("What's new").
 */
export function AppShell({
  appName,
  hubHref,
  nav = [],
  children,
}: {
  /** Shown next to "HAPs Hub"; leave out on the Hub itself. */
  appName?: string;
  /** Link back to the Hub landing page. */
  hubHref: string;
  nav?: NavItem[];
  children: ReactNode;
}) {
  const { access, signOut } = useAuth();
  const released = __APP_VERSION__ !== '0.0.0';
  const tag = `${__APP_NAME__}@${__APP_VERSION__}`;
  const whatsNew = released
    ? `${REPO}/releases/tag/${encodeURIComponent(tag)}`
    : `${REPO}/blob/main/${__APP_NAME__ === 'hub' ? 'hub' : `apps/${__APP_NAME__}`}/CHANGELOG.md`;

  return (
    <div className="hh-shell">
      <header className="hh-header">
        <div className="hh-header__inner">
          <a className="hh-brand" href={hubHref}>
            HAPs Hub {appName && <span className="hh-brand__app">· {appName}</span>}
          </a>
          <nav className="hh-nav" aria-label="Main">
            {nav.map((item) => (
              <a key={item.href} href={item.href} aria-current={item.current ? 'page' : undefined}>
                {item.label}
              </a>
            ))}
            {access?.person && (
              <span className="hh-small hh-muted" title={access.person.email ?? undefined}>
                {access.person.full_name}
                {access.is_admin ? ' (admin)' : ''}
              </span>
            )}
            <button className="hh-button" onClick={() => void signOut()}>
              Sign out
            </button>
          </nav>
        </div>
      </header>
      <main className="hh-main">{children}</main>
      <footer className="hh-footer">
        <div className="hh-footer__inner">
          <span>HAPs Lab</span>
          <span>
            {appName ?? 'Hub'} {released ? `v${__APP_VERSION__}` : '(development build)'}
          </span>
          <a href={whatsNew} target="_blank" rel="noreferrer">
            What&rsquo;s new
          </a>
        </div>
      </footer>
    </div>
  );
}
