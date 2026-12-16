import { useEffect, useState } from 'react';

/**
 * Minimal router for GitHub Pages: pages live after the # (for example
 * /haps-hub/#/account), so a page reload never hits a missing file.
 */
export function useHashRoute(): string {
  const read = () => window.location.hash.replace(/^#/, '') || '/';
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
