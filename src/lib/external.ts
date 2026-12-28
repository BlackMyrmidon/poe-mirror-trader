import { desktop } from './desktop';

/** Open an http(s) URL in the user's default browser (desktop shell or browser tab). */
export function openExternalUrl(url: string): void {
  if (!/^https?:\/\//i.test(url)) return;
  const bridge = desktop();
  if (bridge) {
    const fallback = () => {
      try {
        window.open(url, '_blank', 'noopener,noreferrer');
      } catch {
        // ignore popup failures
      }
    };
    void bridge
      .openExternal(url)
      .then((ok) => {
        if (!ok) fallback();
      })
      .catch(fallback);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
