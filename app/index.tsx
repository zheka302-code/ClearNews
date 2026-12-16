import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StoryCard } from '@/components/StoryCard';
import { NewsColors, NewsRadius, NewsSpacing } from '@/constants/newsTheme';
import type { StoryCluster } from '@/schemas/news';
import { refreshNews, useNewsStore } from '@/services/newsStore';
import {
  formatRelativeTime,
  getStoryCategory,
  STORY_CATEGORIES,
  type StoryCategoryFilter,
} from '@/utils/story';

type FeedFilter = 'all' | 'blindspots' | 'unread' | 'bookmarks';

const FILTERS: { key: FeedFilter; label: string }[] = [
  { key: 'all', label: 'Alle' },
  { key: 'blindspots', label: 'Blindspots' },
  { key: 'unread', label: 'Ungelesen' },
  { key: 'bookmarks', label: 'Lesezeichen' },
];

export default function FeedScreen() {
  const router = useRouter();
  const { feed, readIds, bookmarks, isLoading, isRefreshing, error } = useNewsStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [category, setCategory] = useState<StoryCategoryFilter>('Alle');

  const stories = useMemo<StoryCluster[]>(() => feed?.stories ?? [], [feed]);

  const articleTotal = useMemo(
    () => stories.reduce((sum, story) => sum + story.articleCount, 0),
    [stories]
  );

  const filteredStories = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return stories.filter((story) => {
      if (filter === 'blindspots' && story.blindspotType === 'none') {
        return false;
      }
      if (filter === 'unread' && readIds.has(story.id)) {
        return false;
      }
      if (filter === 'bookmarks' && !bookmarks.has(story.id)) {
        return false;
      }
      if (category !== 'Alle' && getStoryCategory(story) !== category) {
        return false;
      }
      if (normalizedQuery.length === 0) {
        return true;
      }
      return (
        story.title.toLowerCase().includes(normalizedQuery) ||
        story.summary.toLowerCase().includes(normalizedQuery) ||
        story.articles.some((article) =>
          article.sourceName.toLowerCase().includes(normalizedQuery)
        )
      );
    });
  }, [stories, query, filter, category, readIds, bookmarks]);

  const hasActiveFilters = query.trim().length > 0 || filter !== 'all' || category !== 'Alle';
  const statusColor = feed ? (error ? NewsColors.warning : NewsColors.success) : NewsColors.warning;
  const statusLabel = feed
    ? `Aktualisiert ${formatRelativeTime(feed.generatedAt)}`
    : isLoading
      ? 'Lade Feed…'
      : 'Kein Feed verfügbar';

  function resetFilters(): void {
    setQuery('');
    setFilter('all');
    setCategory('Alle');
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.appTitle}>ClearNews</Text>
          <Text style={styles.appSubtitle}>Perspektiven statt Filterblasen</Text>
        </View>
        <Pressable
          onPress={() => router.push('/audit')}
          style={({ pressed }) => [styles.auditButton, pressed && styles.pressed]}>
          <Text style={styles.auditButtonText}>Transparenz</Text>
        </Pressable>
      </View>

      <View style={styles.statusRow}>
        <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
        <Text style={styles.statusText}>{statusLabel}</Text>
        <Text style={styles.statusDivider}>·</Text>
        <Text style={styles.statusText}>{feed?.storyCount ?? 0} Themen</Text>
        <Text style={styles.statusDivider}>·</Text>
        <Text style={styles.statusText}>{articleTotal} Artikel</Text>
      </View>

      <View style={styles.searchBox}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Thema, Schlagzeile oder Quelle suchen"
          placeholderTextColor={NewsColors.textSecondary}
          style={styles.searchInput}
          autoCorrect={false}
          returnKeyType="search"
        />
        {query.length > 0 ? (
          <Pressable onPress={() => setQuery('')} hitSlop={10}>
            <Text style={styles.clearButton}>×</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}>
        {FILTERS.map((item) => {
          const active = filter === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setFilter(item.key)}
              style={[styles.filterChip, active && styles.filterChipActive]}>
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryRow}>
        {STORY_CATEGORIES.map((item) => {
          const active = category === item;
          return (
            <Pressable
              key={item}
              onPress={() => setCategory(item)}
              style={[styles.categoryChip, active && styles.categoryChipActive]}>
              <Text style={[styles.categoryText, active && styles.categoryTextActive]}>{item}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {error ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <FlatList
        data={filteredStories}
        style={styles.list}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <StoryCard
            story={item}
            isRead={readIds.has(item.id)}
            isBookmarked={bookmarks.has(item.id)}
            onPress={() =>
              router.push({ pathname: '/story/[id]', params: { id: item.id } })
            }
          />
        )}
        contentContainerStyle={[
          styles.listContent,
          filteredStories.length === 0 && styles.listContentEmpty,
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              void refreshNews();
            }}
            tintColor={NewsColors.textPrimary}
            colors={[NewsColors.link]}
            progressBackgroundColor={NewsColors.card}
          />
        }
        ListEmptyComponent={
          isLoading && stories.length === 0 ? (
            <ActivityIndicator color={NewsColors.link} style={styles.loader} />
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>Keine Stories gefunden</Text>
              <Text style={styles.emptyText}>
                Passe Suche, Filter oder Kategorie an, um wieder Themen zu sehen.
              </Text>
              {hasActiveFilters ? (
                <Pressable
                  onPress={resetFilters}
                  style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}>
                  <Text style={styles.resetButtonText}>Filter zurücksetzen</Text>
                </Pressable>
              ) : null}
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: NewsColors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: NewsSpacing.lg,
    paddingTop: NewsSpacing.md,
  },
  headerText: {
    flex: 1,
  },
  appTitle: {
    color: NewsColors.textPrimary,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  appSubtitle: {
    color: NewsColors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  auditButton: {
    paddingHorizontal: NewsSpacing.md,
    paddingVertical: NewsSpacing.sm,
    borderRadius: NewsRadius.pill,
    borderWidth: 1,
    borderColor: NewsColors.border,
    backgroundColor: NewsColors.card,
  },
  auditButtonText: {
    color: NewsColors.link,
    fontSize: 12,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.7,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: NewsSpacing.sm,
    paddingHorizontal: NewsSpacing.lg,
    marginTop: NewsSpacing.sm,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: NewsRadius.pill,
  },
  statusText: {
    color: NewsColors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  statusDivider: {
    color: NewsColors.border,
    fontSize: 11,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: NewsSpacing.sm,
    marginHorizontal: NewsSpacing.lg,
    marginTop: NewsSpacing.lg,
    paddingHorizontal: NewsSpacing.md,
    height: 44,
    borderRadius: NewsRadius.medium,
    backgroundColor: NewsColors.card,
    borderWidth: 1,
    borderColor: NewsColors.border,
  },
  searchIcon: {
    color: NewsColors.textSecondary,
    fontSize: 20,
    marginTop: -2,
  },
  searchInput: {
    flex: 1,
    color: NewsColors.textPrimary,
    fontSize: 14,
    paddingVertical: 0,
  },
  clearButton: {
    color: NewsColors.textSecondary,
    fontSize: 22,
    lineHeight: 24,
  },
  chipRow: {
    gap: NewsSpacing.sm,
    paddingHorizontal: NewsSpacing.lg,
    paddingTop: NewsSpacing.lg,
  },
  filterChip: {
    paddingHorizontal: NewsSpacing.lg,
    paddingVertical: NewsSpacing.sm,
    borderRadius: NewsRadius.pill,
    borderWidth: 1,
    borderColor: NewsColors.border,
    backgroundColor: NewsColors.card,
  },
  filterChipActive: {
    backgroundColor: NewsColors.link,
    borderColor: NewsColors.link,
  },
  filterText: {
    color: NewsColors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  filterTextActive: {
    color: '#FFFFFF',
  },
  categoryRow: {
    gap: NewsSpacing.sm,
    paddingHorizontal: NewsSpacing.lg,
    paddingTop: NewsSpacing.sm,
    paddingBottom: NewsSpacing.sm,
  },
  categoryChip: {
    paddingHorizontal: NewsSpacing.md,
    paddingVertical: 6,
    borderRadius: NewsRadius.pill,
    backgroundColor: NewsColors.mutedSurface,
    borderWidth: 1,
    borderColor: NewsColors.border,
  },
  categoryChipActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.16)',
    borderColor: 'rgba(59, 130, 246, 0.6)',
  },
  categoryText: {
    color: NewsColors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  categoryTextActive: {
    color: NewsColors.link,
  },
  errorBanner: {
    marginHorizontal: NewsSpacing.lg,
    marginBottom: NewsSpacing.sm,
    padding: NewsSpacing.md,
    borderRadius: NewsRadius.medium,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  errorText: {
    color: NewsColors.blindspot,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  list: {
    flex: 1,
  },
  listContent: {
    gap: NewsSpacing.md,
    paddingHorizontal: NewsSpacing.lg,
    paddingTop: NewsSpacing.sm,
    paddingBottom: NewsSpacing.xxl,
  },
  listContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  loader: {
    marginTop: NewsSpacing.xxl,
  },
  emptyState: {
    alignItems: 'center',
    paddingHorizontal: NewsSpacing.xl,
    gap: NewsSpacing.sm,
  },
  emptyTitle: {
    color: NewsColors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyText: {
    color: NewsColors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  resetButton: {
    marginTop: NewsSpacing.sm,
    paddingHorizontal: NewsSpacing.lg,
    paddingVertical: NewsSpacing.sm,
    borderRadius: NewsRadius.pill,
    backgroundColor: NewsColors.link,
  },
  resetButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
