export const REMOTE_FEED_URL =
  'https://raw.githubusercontent.com/DEIN-GITHUB-USER/PerspektivRadar/main/data/feed.json';

export const REMOTE_AUDIT_URL =
  'https://raw.githubusercontent.com/DEIN-GITHUB-USER/PerspektivRadar/main/data/audit.json';

const PLACEHOLDER_MARKERS = [
  'dein-github-user',
  'your-github-user',
  'example.com',
  'example.org',
  'placeholder',
];

export function isPlaceholderUrl(url: string): boolean {
  const normalized = url.trim().toLowerCase();
  if (normalized.length === 0) {
    return true;
  }
  return PLACEHOLDER_MARKERS.some((marker) => normalized.includes(marker));
}

export function hasConfiguredRemote(url: string): boolean {
  const normalized = url.trim();
  return /^https?:\/\//i.test(normalized) && !isPlaceholderUrl(normalized);
}
