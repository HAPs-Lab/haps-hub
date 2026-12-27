/** Opens another page of this app (hash routes, see useHashRoute in core/ui). */
export function goTo(hash: string): void {
  window.location.hash = hash;
}
