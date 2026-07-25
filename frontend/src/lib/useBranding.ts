/**
 * Opis: Hook pobierający publiczny branding portalu (nazwa, logo, favicon, kontakt/pomoc).
 * Endpoint /settings/public jest publiczny — działa też przed zalogowaniem.
 */
import useSWR from 'swr';
import { fetcher } from './swr';

export interface Branding {
  portalName: string;
  contactPhone: string;
  contactEmail: string;
  contactPersonName: string;
  helpText: string;
  logoUrl: string;
  faviconUrl: string;
}

export const BRANDING_DEFAULTS: Branding = {
  portalName: 'Portal Aukcyjny',
  contactPhone: '',
  contactEmail: '',
  contactPersonName: '',
  helpText: '',
  logoUrl: '',
  faviconUrl: '',
};

export const BRANDING_KEY = '/settings/public';

export function useBranding(): Branding {
  const { data } = useSWR<Branding>(BRANDING_KEY, fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 60000,
  });
  return data || BRANDING_DEFAULTS;
}

/** Czy są jakiekolwiek dane kontaktowe/pomocy do pokazania. */
export function hasContact(b: Branding): boolean {
  return !!(b.contactPhone || b.contactEmail || b.helpText || b.contactPersonName);
}
