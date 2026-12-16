export const NewsColors = {
  background: '#090D16',
  card: '#111827',
  border: '#1E293B',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  link: '#3B82F6',
  left: '#3B82F6',
  center: '#64748B',
  right: '#EF4444',
  blindspot: '#F59E0B',
  success: '#22C55E',
  warning: '#F59E0B',
  danger: '#EF4444',
  mutedSurface: '#0F172A',
  overlay: 'rgba(248, 250, 252, 0.08)',
} as const;

export const BiasColors: Record<'left' | 'center_left' | 'center' | 'center_right' | 'right', string> = {
  left: '#3B82F6',
  center_left: '#60A5FA',
  center: '#64748B',
  center_right: '#F87171',
  right: '#EF4444',
};

export const FactualityColors = {
  high: '#22C55E',
  medium: '#F59E0B',
  low: '#EF4444',
} as const;

export const NewsRadius = {
  small: 8,
  medium: 12,
  large: 16,
  pill: 999,
} as const;

export const NewsSpacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;
