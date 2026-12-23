import { useCallback } from 'react';
import { Notice, Skeleton } from 'core/ui';
import { fetchContact } from '../data';
import { useLoad } from '../hooks';
import { SitePage } from './SitePage';

/** Where the Review page sends people: the contact's site, with the contact open. */
export function ContactPage({ contactId, onSite }: { contactId: string; onSite: (projectId: string) => void }) {
  const load = useCallback(async () => ({ contact: await fetchContact(contactId) }), [contactId]);
  const { data, error } = useLoad(load);
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={3} />;
  if (!data.contact) {
    return (
      <Notice kind="error">
        This contact was not found. <a href="#/">See all sites</a>.
      </Notice>
    );
  }
  return <SitePage siteId={data.contact.site_id} openContact={contactId} onSite={onSite} />;
}
