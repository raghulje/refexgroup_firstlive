import { footerService, globalSettingsService, navigationService, socialLinksService } from './apiService';

const CACHE_TTL_MS = 5 * 60 * 1000;

type CacheEntry<T> = {
  ts: number;
  promise: Promise<T>;
};

let epoch = 0;

let navigationCache: CacheEntry<any[]> | null = null;
let footerCache: CacheEntry<any[]> | null = null;
let socialCache: CacheEntry<any[]> | null = null;
let globalSettingsCache: CacheEntry<any> | null = null;

let navigationInflight: Promise<any[]> | null = null;
let footerInflight: Promise<any[]> | null = null;
let socialInflight: Promise<any[]> | null = null;
let globalSettingsInflight: Promise<any> | null = null;

const isFresh = (entry: CacheEntry<unknown> | null): boolean => {
  return !!entry && (Date.now() - entry.ts) < CACHE_TTL_MS;
};

/**
 * Forget in-flight site requests without dropping a response that already succeeded.
 * Route cleanup calls this in the same turn it aborts Axios, before the next page starts.
 * A rejected or aborted promise is never stored for the 5-minute TTL.
 */
export const dropInflightSiteData = (): void => {
  epoch += 1;
  navigationInflight = null;
  footerInflight = null;
  socialInflight = null;
  globalSettingsInflight = null;
};

function loadCached<T>(
  readCache: () => CacheEntry<T> | null,
  writeCache: (entry: CacheEntry<T>) => void,
  readInflight: () => Promise<T> | null,
  writeInflight: (promise: Promise<T> | null) => void,
  fetcher: () => Promise<T>,
): Promise<T> {
  const cached = readCache();
  if (isFresh(cached)) return cached!.promise;

  const existing = readInflight();
  if (existing) return existing;

  const startedAt = epoch;
  const promise = fetcher()
    .then((data) => {
      if (startedAt === epoch) {
        writeCache({ ts: Date.now(), promise: Promise.resolve(data) });
      }
      return data;
    })
    .finally(() => {
      if (readInflight() === promise) writeInflight(null);
    });

  writeInflight(promise);
  return promise;
}

export const getCachedNavigation = (): Promise<any[]> => {
  return loadCached(
    () => navigationCache,
    (entry) => { navigationCache = entry; },
    () => navigationInflight,
    (promise) => { navigationInflight = promise; },
    () => navigationService.getByLocation('header'),
  );
};

export const getCachedFooterSections = (): Promise<any[]> => {
  return loadCached(
    () => footerCache,
    (entry) => { footerCache = entry; },
    () => footerInflight,
    (promise) => { footerInflight = promise; },
    () => footerService.getAll(),
  );
};

export const getCachedSocialLinks = (): Promise<any[]> => {
  return loadCached(
    () => socialCache,
    (entry) => { socialCache = entry; },
    () => socialInflight,
    (promise) => { socialInflight = promise; },
    () => socialLinksService.getAll(),
  );
};

export const getCachedGlobalSettings = (): Promise<any> => {
  return loadCached(
    () => globalSettingsCache,
    (entry) => { globalSettingsCache = entry; },
    () => globalSettingsInflight,
    (promise) => { globalSettingsInflight = promise; },
    () => globalSettingsService.getAll(),
  );
};

export const invalidateSiteDataCache = (): void => {
  dropInflightSiteData();
  navigationCache = null;
  footerCache = null;
  socialCache = null;
  globalSettingsCache = null;
};
