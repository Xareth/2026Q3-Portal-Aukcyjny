/**
 * Opis: Powiadomienia push w przeglądarce (Web Notifications API). Preferencja
 * per-użytkownik trzymana w localStorage; wymaga zgody przeglądarki (pyta).
 * To lekki wariant (działa, gdy karta portalu jest otwarta) — bez service workera.
 */
const KEY = 'push-notifications';

export type PushState = 'granted' | 'denied' | 'default' | 'unsupported';

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

/** Stan zgody przeglądarki. */
export function permissionState(): PushState {
  if (!pushSupported()) return 'unsupported';
  return Notification.permission as PushState;
}

/** Czy użytkownik włączył push w ustawieniach (niezależnie od zgody). */
export function pushPref(): boolean {
  return typeof window !== 'undefined' && localStorage.getItem(KEY) === 'on';
}

/** Czy realnie wysyłać push: włączone + zgoda udzielona. */
export function pushActive(): boolean {
  return pushSupported() && pushPref() && Notification.permission === 'granted';
}

/** Włącz push — poproś o zgodę, jeśli trzeba. Zwraca stan po próbie. */
export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  let perm = Notification.permission;
  if (perm === 'default') {
    perm = await Notification.requestPermission();
  }
  if (perm === 'granted') {
    localStorage.setItem(KEY, 'on');
    return 'granted';
  }
  localStorage.setItem(KEY, 'off');
  return perm as PushState;
}

export function disablePush(): void {
  if (typeof window !== 'undefined') localStorage.setItem(KEY, 'off');
}

/** Pokaż powiadomienie systemowe przeglądarki. */
export function fireBrowserNotification(title: string, body: string, iconUrl?: string, onClick?: () => void): void {
  try {
    const n = new Notification(title, { body, icon: iconUrl || '/favicon.ico' });
    if (onClick) {
      n.onclick = () => {
        window.focus();
        onClick();
        n.close();
      };
    }
  } catch {
    /* przeglądarka może zablokować w niektórych kontekstach */
  }
}
