import { Capacitor } from '@capacitor/core';

export type AppMode = 'admin' | 'message' | 'customer';

const ADMIN_API_ORIGIN = 'https://ggadminpanel-jade.vercel.app';
const MESSAGE_API_ORIGIN = 'https://message.glamourgalleria.top';
const STOREFRONT_API_ORIGIN = 'https://glamourgalleria.top';

function normalizeAppMode(raw?: string): AppMode {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'admin') return 'admin';
  if (clean === 'message' || clean === 'gg-message') return 'message';
  return 'customer';
}

export function isNativeCapacitorApp(): boolean {
  try {
    return typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getAppMode(): AppMode {
  if (typeof window !== 'undefined' && window.__APP_MODE__) {
    return normalizeAppMode(window.__APP_MODE__);
  }
  const viteDefined = String(
    (import.meta.env?.APP_MODE as string | undefined) ||
      (import.meta.env?.VITE_APP_MODE as string | undefined) ||
      ''
  ).trim();
  if (viteDefined) {
    return normalizeAppMode(viteDefined);
  }
  if (typeof window !== 'undefined') {
    const hostname = String(window.location?.hostname || '')
      .trim()
      .toLowerCase();
    if (
      hostname === 'message.glamourgalleria.top' ||
      hostname.startsWith('message.') ||
      hostname === 'ge.glamourgalleria.top' ||
      hostname.startsWith('ge.')
    ) {
      return 'message';
    }
    if (
      hostname === 'admin.glamourgalleria.top' ||
      hostname.startsWith('admin.') ||
      hostname.startsWith('ggadminpanel')
    ) {
      return 'admin';
    }
  }
  if (isNativeCapacitorApp()) {
    return 'admin';
  }
  return 'customer';
}

export function isAdminOnlyAppMode(): boolean {
  return getAppMode() === 'admin';
}

export const MAIN_STOREFRONT_ORIGIN = STOREFRONT_API_ORIGIN;

export function isStandaloneGgMessageHost(): boolean {
  const mode = getAppMode();
  if (mode === 'admin') return false;
  if (mode === 'message') return true;
  if (typeof window === 'undefined') return false;
  const hostname = String(window.location?.hostname || '')
    .trim()
    .toLowerCase();
  return (
    hostname === 'message.glamourgalleria.top' ||
    hostname.startsWith('message.') ||
    hostname === 'ge.glamourgalleria.top' ||
    hostname.startsWith('ge.')
  );
}

export function resolveApiUrl(path: string): string {
  if (!path.startsWith('/')) return path;
  if (typeof window !== 'undefined' && window.location) {
    const protocol = String(window.location.protocol || '').toLowerCase();
    const hostname = String(window.location.hostname || '').toLowerCase();
    const isRemoteHttpPage =
      (protocol === 'https:' || protocol === 'http:') &&
      Boolean(hostname) &&
      hostname !== 'localhost' &&
      hostname !== '127.0.0.1';
    if (isRemoteHttpPage) {
      return path;
    }
  }
  if (isNativeCapacitorApp()) {
    const mode = getAppMode();
    if (mode === 'admin') return `${ADMIN_API_ORIGIN}${path}`;
    if (mode === 'message') return `${MESSAGE_API_ORIGIN}${path}`;
    return `${STOREFRONT_API_ORIGIN}${path}`;
  }
  return path;
}

