import { StyleSheet, Text, View } from 'react-native';

import { NewsColors, NewsRadius, NewsSpacing } from '@/constants/newsTheme';
import type { BlindspotType } from '@/schemas/news';
import { getBlindspotLabel } from '@/utils/story';

type BlindspotBadgeProps = {
  type: BlindspotType;
};

export function BlindspotBadge({ type }: BlindspotBadgeProps) {
  const label = getBlindspotLabel(type);
  if (!label) {
    return null;
  }

  return (
    <View style={styles.badge}>
      <View style={styles.dot} />
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: NewsSpacing.xs,
    paddingHorizontal: NewsSpacing.sm,
    paddingVertical: NewsSpacing.xs,
    borderRadius: NewsRadius.pill,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: NewsRadius.pill,
    backgroundColor: NewsColors.blindspot,
  },
  text: {
    color: NewsColors.blindspot,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
