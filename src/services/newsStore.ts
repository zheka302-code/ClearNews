import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { z } from 'zod';

import sourcesJson from '../../config/sources.json';
import embeddedAuditJson from '../../data/audit.json';
import embeddedFeedJson from '../../data/feed.json';
import { hasConfiguredRemote, REMOTE_AUDIT_URL, REMOTE_FEED_URL } from '@/config/appConfig';
import {
  AuditLogSchema,
  FeedOutputSchema,
  SourceConfigSchema,
  type AuditLog,
  type FeedOutput,
  type SourceConfig,
} from '@/schemas/news';

const STORAGE_KEYS = {
  feedCache: '@perspektivradar/feed-cache-v1',
  auditCache: '@perspektivradar/audit-cache-v1',
  readIds: '@perspektivradar/read-ids-v1',
  bookmarks: '@perspektivradar/bookmarks-v1',
} as const;

const sourcesResult = z.array(SourceConfigSchema).safeParse(sourcesJson);
export const SOURCES: SourceConfig[] = sourcesResult.success ? sourcesResult.data : [];

const embeddedFeedResult = FeedOutputSchema.safeParse(embeddedFeedJson);
const embeddedAuditResult = AuditLogSchema.safeParse(embeddedAuditJson);
const embeddedFeed: FeedOutput | null = embeddedFeedResult.success ? embeddedFeedResult.data : null;
const embeddedAudit: AuditLog | null = embeddedAuditResult.success ? embeddedAuditResult.data : null;

export type NewsStoreState = {
  feed: FeedOutput | null;
  audit: AuditLog | null;
  readIds: ReadonlySet<string>;
  bookmarks: ReadonlySet<string>;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
};

let state: NewsStoreState = {
  feed: embeddedFeed,
  audit: embeddedAudit,
  readIds: new Set<string>(),
  bookmarks: new Set<string>(),
  isLoading: true,
  isRefreshing: false,
  error: null,
};

const listeners = new Set<() => void>();
let initializePromise: Promise<void> | null = null;

function emit(next: NewsStoreState): void {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): NewsStoreState {
  return state;
}

export function useNewsStore(): NewsStoreState {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    void initializeNewsStore();
  }, []);

  return snapshot;
}

async function readStorageJson(key: string): Promise<unknown> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

async function writeStorageJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    return;
  }
}

function toStringSet(value: unknown): Set<string> {
  if (!Array.isArray(value)) {
    return new Set<string>();
  }
  return new Set(
    value.filter((item): item is string => typeof item === 'string' && item.length > 0)
  );
}

type LocalNewsData = {
  feed: FeedOutput | null;
  audit: AuditLog | null;
  readIds: Set<string>;
  bookmarks: Set<string>;
};

async function loadLocalData(): Promise<LocalNewsData> {
  const [cachedFeedRaw, cachedAuditRaw, readIdsRaw, bookmarksRaw] = await Promise.all([
    readStorageJson(STORAGE_KEYS.feedCache),
    readStorageJson(STORAGE_KEYS.auditCache),
    readStorageJson(STORAGE_KEYS.readIds),
    readStorageJson(STORAGE_KEYS.bookmarks),
  ]);

  const cachedFeed = FeedOutputSchema.safeParse(cachedFeedRaw);
  const cachedAudit = AuditLogSchema.safeParse(cachedAuditRaw);

  return {
    feed: cachedFeed.success ? cachedFeed.data : embeddedFeed,
    audit: cachedAudit.success ? cachedAudit.data : embeddedAudit,
    readIds: toStringSet(readIdsRaw),
    bookmarks: toStringSet(bookmarksRaw),
  };
}

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timeout);
  }
}

export function initializeNewsStore(): Promise<void> {
  if (!initializePromise) {
    initializePromise = (async () => {
      const local = await loadLocalData();
      const readIds = new Set([...local.readIds, ...state.readIds]);
      const bookmarks = new Set([...local.bookmarks, ...state.bookmarks]);
      emit({
        ...state,
        feed: local.feed,
        audit: local.audit,
        readIds,
        bookmarks,
        isLoading: false,
      });

      if (hasConfiguredRemote(REMOTE_FEED_URL) || hasConfiguredRemote(REMOTE_AUDIT_URL)) {
        await refreshNews();
      }
    })();
  }
  return initializePromise;
}

export async function refreshNews(): Promise<void> {
  if (state.isRefreshing) {
    return;
  }

  emit({ ...state, isRefreshing: true, error: null });

  const errors: string[] = [];
  let feed = state.feed;
  let audit = state.audit;
  let remoteAttempted = false;

  if (hasConfiguredRemote(REMOTE_FEED_URL)) {
    remoteAttempted = true;
    try {
      const parsed = FeedOutputSchema.parse(await fetchJson(REMOTE_FEED_URL));
      feed = parsed;
      await writeStorageJson(STORAGE_KEYS.feedCache, parsed);
    } catch {
      errors.push('Feed konnte nicht aktualisiert werden – letzter Stand wird angezeigt.');
    }
  }

  if (hasConfiguredRemote(REMOTE_AUDIT_URL)) {
    remoteAttempted = true;
    try {
      const parsed = AuditLogSchema.parse(await fetchJson(REMOTE_AUDIT_URL));
      audit = parsed;
      await writeStorageJson(STORAGE_KEYS.auditCache, parsed);
    } catch {
      errors.push('Audit-Log konnte nicht aktualisiert werden – letzter Stand wird angezeigt.');
    }
  }

  if (!remoteAttempted) {
    const local = await loadLocalData();
    feed = local.feed;
    audit = local.audit;
  }

  emit({
    ...state,
    feed,
    audit,
    isLoading: false,
    isRefreshing: false,
    error: errors.length > 0 ? errors.join(' ') : null,
  });
}

export function markStoryRead(id: string): void {
  if (state.readIds.has(id)) {
    return;
  }
  const readIds = new Set(state.readIds);
  readIds.add(id);
  emit({ ...state, readIds });
  void writeStorageJson(STORAGE_KEYS.readIds, Array.from(readIds));
}

export function toggleStoryRead(id: string): void {
  const readIds = new Set(state.readIds);
  if (readIds.has(id)) {
    readIds.delete(id);
  } else {
    readIds.add(id);
  }
  emit({ ...state, readIds });
  void writeStorageJson(STORAGE_KEYS.readIds, Array.from(readIds));
}

export function toggleBookmark(id: string): void {
  const bookmarks = new Set(state.bookmarks);
  if (bookmarks.has(id)) {
    bookmarks.delete(id);
  } else {
    bookmarks.add(id);
  }
  emit({ ...state, bookmarks });
  void writeStorageJson(STORAGE_KEYS.bookmarks, Array.from(bookmarks));
}
