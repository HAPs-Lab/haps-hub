import { useAuth } from '../auth/context';
import { canView } from '../data/access';
import { ButtonLink } from './Controls';
import { recordUrl } from './links';
import { appLook } from './looks';

/**
 * A small button to where something lives in another app, with the icon and colour of that
 * app. Shows nothing to people who cannot open the app.
 */
export function OpenIn({
  app,
  page,
  id,
  label,
  iconOnly,
  small = true,
}: {
  app: string;
  /** Kind of page, as in core/ui/links.ts: usually the table of the record. */
  page: string;
  id: string;
  /** What it opens: "Open in People", or the code of a record. */
  label: string;
  /** For rows with several icons; the label shows on hover and is read aloud. */
  iconOnly?: boolean;
  /** Off next to the main buttons of a page, so that they line up. */
  small?: boolean;
}) {
  const { access } = useAuth();
  const { icon: Icon, tone } = appLook(app);
  const url = recordUrl(page, id);
  if (!url || !canView(access, app)) return null;
  if (iconOnly) {
    return (
      <a href={url} data-tone={tone} aria-label={label} title={label} className="hh-button hh-button--soft hh-button--icon">
        <Icon aria-hidden="true" />
      </a>
    );
  }
  return (
    <ButtonLink small={small} compact={!small} kind="soft" tone={tone} icon={Icon} href={url}>
      {label}
    </ButtonLink>
  );
}
