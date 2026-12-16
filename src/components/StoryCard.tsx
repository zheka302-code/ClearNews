import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BiasBar } from '@/components/BiasBar';
import { BlindspotBadge } from '@/components/BlindspotBadge';
import { NewsColors, NewsRadius, NewsSpacing } from '@/constants/newsTheme';
import type { StoryCluster } from '@/schemas/news';
import { formatRelativeTime, getStoryCategory } from '@/utils/story';

type StoryCardProps = {
  story: StoryCluster;
  isRead: boolean;
  isBookmarked: boolean;
  onPress: () => void;
};

export function StoryCard({ story, isRead, isBookmarked, onPress }: StoryCardProps) {
  const category = getStoryCategory(story);

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: NewsColors.border }}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.topRow}>
        <View style={styles.metaLeft}>
          <View style={styles.categoryTag}>
            <Text style={styles.categoryText}>{category}</Text>
          </View>
          <Text style={styles.time}>{formatRelativeTime(story.latestPublishedAt)}</Text>
        </View>
        <View style={styles.metaRight}>
          {isBookmarked ? <Text style={styles.bookmark}>★</Text> : null}
          {!isRead ? <View style={styles.unreadDot} /> : null}
        </View>
      </View>

      <BlindspotBadge type={story.blindspotType} />

      <Text style={[styles.title, isRead && styles.readTitle]} numberOfLines={3}>
        {story.title}
      </Text>
      <Text style={styles.teaser} numberOfLines={3}>
        {story.summary}
      </Text>

      <BiasBar
        leftPercent={story.leftPercent}
        centerPercent={story.centerPercent}
        rightPercent={story.rightPercent}
        sourceCount={story.sourceCount}
      />

      <View style={styles.footer}>
        <Text style={styles.footerText}>{story.articleCount} Artikel</Text>
        <Text style={styles.footerText}>{isRead ? 'Gelesen' : 'Ungelesen'}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: NewsColors.card,
    borderRadius: NewsRadius.large,
    borderWidth: 1,
    borderColor: NewsColors.border,
    padding: NewsSpacing.lg,
    gap: NewsSpacing.md,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.86,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: NewsSpacing.sm,
  },
  metaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: NewsSpacing.sm,
  },
  categoryTag: {
    paddingHorizontal: NewsSpacing.sm,
    paddingVertical: 3,
    borderRadius: NewsRadius.pill,
    backgroundColor: 'rgba(59, 130, 246, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.35)',
  },
  categoryText: {
    color: NewsColors.link,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  time: {
    color: NewsColors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  bookmark: {
    color: NewsColors.blindspot,
    fontSize: 15,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: NewsRadius.pill,
    backgroundColor: NewsColors.link,
  },
  title: {
    color: NewsColors.textPrimary,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
  },
  readTitle: {
    color: '#CBD5E1',
  },
  teaser: {
    color: NewsColors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: NewsColors.border,
    paddingTop: NewsSpacing.sm,
  },
  footerText: {
    color: NewsColors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
