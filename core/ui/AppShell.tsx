import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useAuth } from '../auth/context';
import { AppBadge, Avatar, Chip, HubMark } from './Badges';
import { Button, ButtonLink } from './Controls';
import { Crown, LogOut, Sparkles, UserRound, type LucideIcon } from './icons';
import { HUB_HREF } from './links';
import { appLook } from './looks';
import { useHashRoute } from './useHashRoute';

const REPO = 'https://github.com/HAPs-Lab/haps-hub';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  current?: boolean;
  /** Small number on the tab, for things waiting for the person. */
  count?: number;
}

/**
 * Header, tabs, page area and footer of every app. The whole page takes the app's own
 * colour. On phones the tabs move to the bottom of the screen. The footer shows the
 * app's version and links to its release notes ("What's new").
 */
export function AppShell({
  app,
  appName,
  nav = [],
  status,
  children,
}: {
  /** App key from the apps table; leave out on the Hub itself. */
  app?: string;
  appName?: string;
  nav?: NavItem[];
  /** Something always in sight next to the account, such as whether everything is saved. */
  status?: ReactNode;
  children: ReactNode;
}) {
  const route = useHashRoute();
  const { session, loading } = useAuth();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const current = nav.find((n) => n.current);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // A new page: start at the top, and move focus there for keyboards and screen readers.
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [route]);

  const site = appName ? `${appName} · HAPs Hub` : 'HAPs Hub';
  const title = current && current !== nav[0] ? `${current.label} · ${site}` : site;
  useEffect(() => {
    document.title = title;
  }, [title]);

  const released = __APP_VERSION__ !== '0.0.0';
  const whatsNew = released
    ? `${REPO}/releases/tag/${encodeURIComponent(`${__APP_NAME__}@${__APP_VERSION__}`)}`
    : `${REPO}/blob/main/${__APP_NAME__ === 'hub' ? 'hub' : `apps/${__APP_NAME__}`}/CHANGELOG.md`;

  return (
    <div className="hh-shell" data-tone={app ? appLook(app).tone : 'teal'} data-tabs={nav.length > 1 || undefined}>
      <header className="hh-header">
        <div className="hh-header__inner">
          <div className="hh-brands">
          <a className="hh-brand" href={app ? HUB_HREF : '#/'} aria-label="HAPs Hub: all apps" title="All apps">
            <HubMark />
            <span className={app && 'hh-brand__name--short'}>HAPs Hub</span>
          </a>
          {app && (
            <a className="hh-brand" href="#/">
              <AppBadge app={app} size="sm" />
              <span>{appName}</span>
            </a>
          )}
          </div>
          {nav.length > 1 && (
            <nav className="hh-tabs" aria-label="Main">
              {nav.map(({ icon: Icon, ...item }) => (
                <a key={item.href} href={item.href} aria-current={item.current ? 'page' : undefined}>
                  <Icon aria-hidden="true" />
                  <span className="hh-text">{item.label}</span>
                  {!!item.count && (
                    <span className="hh-count" data-tone="amber">
                      {item.count}
                      <span className="hh-visually-hidden"> waiting</span>
                    </span>
                  )}
                </a>
              ))}
            </nav>
          )}
          {session ? <UserMenu status={status} /> : !loading && <SignInLink />}
        </div>
      </header>
      <main className="hh-main" ref={main} tabIndex={-1}>
        <div key={route} className="hh-page">
          {children}
        </div>
      </main>
      <footer className="hh-footer">
        <a href={whatsNew} target="_blank" rel="noreferrer" title="What’s new in this version">
          <Sparkles aria-hidden="true" />
          <span className="hh-text">
            {appName ?? 'Hub'} {released ? `v${__APP_VERSION__}` : '(development)'}
          </span>
        </a>
      </footer>
    </div>
  );
}

/** Shown by apps that also work without an account (the Air Volume Calculator). */
function SignInLink() {
  return (
    <div className="hh-user">
      <ButtonLink small icon={UserRound} href={HUB_HREF}>
        Sign in
      </ButtonLink>
    </div>
  );
}

function UserMenu({ status }: { status?: ReactNode }) {
  const { access, session, signOut } = useAuth();
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const name = access?.person?.full_name ?? session?.user.email ?? '';
  return (
    <div className="hh-user">
      {status}
      <button type="button" className="hh-user__button" popoverTarget={id} aria-label={`Account: ${name}`} title={name}>
        <Avatar name={name} initials={access?.person?.initials} tone="amber" />
      </button>
      <div ref={menu} id={id} popover="auto" className="hh-menu">
        <div className="hh-menu__who">
          <strong>{name}</strong>
          <span className="hh-meta">{session?.user.email}</span>
          {access?.is_admin && (
            <Chip icon={Crown} tone="amber">
              Hub admin
            </Chip>
          )}
        </div>
        <a
          className="hh-button hh-button--bare"
          href={`${__APP_NAME__ === 'hub' ? '' : HUB_HREF}#/account`}
          onClick={() => menu.current?.hidePopover()}
        >
          <UserRound aria-hidden="true" />
          <span className="hh-text">My account</span>
        </a>
        <Button icon={LogOut} className="hh-button--bare" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </div>
  );
}
