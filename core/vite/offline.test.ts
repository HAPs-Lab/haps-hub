import { describe, expect, it } from 'vitest';
import { serviceWorker } from './offline';

const cacheName = (source: string) => /const CACHE = PREFIX \+ '(\w+)'/.exec(source)?.[1];

describe('the service worker of an app that opens without a connection', () => {
  const source = serviceWorker('example', ['assets/a-1.js', 'assets/b-2.css']);

  it('keeps the page and its files', () => {
    expect(source).toContain('["./","assets/a-1.js","assets/b-2.css"]');
    expect(source).toContain("const PREFIX = 'example-files-'");
  });

  it('is a valid script', () => {
    expect(() => new Function(source)).not.toThrow();
  });

  it('starts a new set of files when one of them changes', () => {
    expect(cacheName(source)).toBeTruthy();
    expect(cacheName(serviceWorker('example', ['assets/a-9.js', 'assets/b-2.css']))).not.toBe(cacheName(source));
  });
});
