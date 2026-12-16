import { StyleSheet, Text, View } from 'react-native';

import { NewsColors, NewsRadius, NewsSpacing } from '@/constants/newsTheme';

type BiasBarProps = {
  leftPercent: number;
  centerPercent: number;
  rightPercent: number;
  sourceCount: number;
};

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function widthPercent(value: number): `${number}%` {
  return `${value}%`;
}

export function BiasBar({
  leftPercent,
  centerPercent,
  rightPercent,
  sourceCount,
}: BiasBarProps) {
  const left = clampPercent(leftPercent);
  const center = clampPercent(centerPercent);
  const right = clampPercent(rightPercent);

  return (
    <View style={styles.container}>
      <View style={styles.bar}>
        {left > 0 ? (
          <View style={[styles.segment, { width: widthPercent(left), backgroundColor: NewsColors.left }]} />
        ) : null}
        {center > 0 ? (
          <View
            style={[styles.segment, { width: widthPercent(center), backgroundColor: NewsColors.center }]}
          />
        ) : null}
        {right > 0 ? (
          <View style={[styles.segment, { width: widthPercent(right), backgroundColor: NewsColors.right }]} />
        ) : null}
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: NewsColors.left }]} />
          <Text style={styles.legendText}>Links {left}%</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: NewsColors.center }]} />
          <Text style={styles.legendText}>Mitte {center}%</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: NewsColors.right }]} />
          <Text style={styles.legendText}>Rechts {right}%</Text>
        </View>
        <Text style={styles.sourceCount}>{sourceCount} Quellen</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: NewsSpacing.sm,
  },
  bar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: NewsRadius.pill,
    overflow: 'hidden',
    backgroundColor: NewsColors.border,
  },
  segment: {
    height: '100%',
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: NewsSpacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: NewsSpacing.xs,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: NewsRadius.pill,
  },
  legendText: {
    color: NewsColors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  sourceCount: {
    marginLeft: 'auto',
    color: NewsColors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
});
