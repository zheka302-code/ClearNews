import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BiasBar } from '@/components/BiasBar';
import { BlindspotBadge } from '@/components/BlindspotBadge';
import {
  BiasColors,
  FactualityColors,
  NewsColors,
  NewsRadius,
  NewsSpacing,
} from '@/constants/newsTheme';
import type { ArticlePerspective, StoryCluster } from '@/schemas/news';
import { markStoryRead, toggleBookmark, useNewsStore } from '@/services/newsStore';
import {
  collectKeyFacts,
  collectOmittedContexts,
  formatBiasTag,
  formatDateTime,
  formatFactuality,
  formatRelativeTime,
  getBlindspotLabel,
  getStoryCategory,
  sortArticlesByBias,
} from '@/utils/story';

export default function StoryDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const storyId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { feed, audit, bookmarks, isLoading } = useNewsStore();
  const [auditOpen, setAuditOpen] = useState(false);

  const story = useMemo(
    () => feed?.stories.find((item) => item.id === storyId) ?? null,
    [feed, storyId]
  );

  const keyFacts = useMemo(() => (story ? collectKeyFacts(story, 8) : []), [story]);
  const omittedContexts = useMemo(() => (story ? collectOmittedContexts(story) : []), [story]);
  const sortedArticles = useMemo(
    () => (story ? sortArticlesByBias(story.articles) : []),
    [story]
  );

  const activeStoryId = story?.id;

  useEffect(() => {
    if (activeStoryId) {
      markStoryRead(activeStoryId);
    }
  }, [activeStoryId]);

  if (!story) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.notFound}>
          <Text style={styles.notFoundTitle}>
            {isLoading ? 'Story wird geladen…' : 'Story nicht gefunden'}
          </Text>
          <Text style={styles.notFoundText}>
            Dieser Beitrag ist im aktuellen Feed nicht enthalten.
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
            <Text style={styles.primaryButtonText}>Zurück zum Feed</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const isBookmarked = bookmarks.has(story.id);
  const blindspotLabel = getBlindspotLabel(story.blindspotType);
  const category = getStoryCategory(story);
  const model = audit?.model ?? 'unbekannt';

  async function handleShare(): Promise<void> {
    if (!story) {
      return;
    }
    const sources = sortArticlesByBias(story.articles)
      .map(
        (article) =>
          `${article.sourceName} (${formatBiasTag(article.bias, article.biasScore)}): ${article.url}`
      )
      .join('\n');
    const message = [
      story.title,
      '',
      story.summary,
      '',
      blindspotLabel
        ? `${blindspotLabel}: Dieses Thema wird von einem politischen Lager weitgehend ausgespart.`
        : 'Alle politischen Lager berichten über dieses Thema.',
      '',
      'Quellen:',
      sources,
      '',
      'Geteilt aus ClearNews',
    ].join('\n');

    try {
      await Share.share({ title: story.title, message });
    } catch {
      return;
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.navBar}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
          <Text style={styles.backButtonText}>‹ Zurück</Text>
        </Pressable>
        <View style={styles.navActions}>
          <Pressable
            onPress={() => toggleBookmark(story.id)}
            style={[styles.iconButton, isBookmarked && styles.iconButtonActive]}>
            <Text style={[styles.iconText, isBookmarked && styles.iconTextActive]}>
              {isBookmarked ? '★' : '☆'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              void handleShare();
            }}
            style={styles.iconButton}>
            <Text style={styles.iconText}>Teilen</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.metaRow}>
          <View style={styles.categoryTag}>
            <Text style={styles.categoryText}>{category}</Text>
          </View>
          <Text style={styles.time}>{formatRelativeTime(story.latestPublishedAt)}</Text>
        </View>

        <BlindspotBadge type={story.blindspotType} />

        <Text style={styles.title}>{story.title}</Text>
        <Text style={styles.summary}>{story.summary}</Text>

        <BiasBar
          leftPercent={story.leftPercent}
          centerPercent={story.centerPercent}
          rightPercent={story.rightPercent}
          sourceCount={story.sourceCount}
        />

        <View style={styles.actionRow}>
          <Pressable
            onPress={() => toggleBookmark(story.id)}
            style={({ pressed }) => [
              styles.actionButton,
              isBookmarked && styles.actionButtonActive,
              pressed && styles.pressed,
            ]}>
            <Text style={[styles.actionButtonText, isBookmarked && styles.actionButtonTextActive]}>
              {isBookmarked ? '★ Lesezeichen gesetzt' : '☆ Lesezeichen'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              void handleShare();
            }}
            style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
            <Text style={styles.actionButtonText}>Teilen</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Key Facts</Text>
          {keyFacts.map((fact, index) => (
            <View key={`${fact.sourceName}-${index}`} style={styles.bulletRow}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.bulletText}>
                {fact.text}
                <Text style={styles.bulletSource}> ({fact.sourceName})</Text>
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.omittedBox}>
          <Text style={styles.omittedTitle}>Was andere verschweigen / Kontext-Unterschiede</Text>
          {omittedContexts.map((item, index) => (
            <View key={`${item.sourceName}-${index}`} style={styles.omittedItem}>
              <Text style={styles.omittedSource}>
                {item.sourceName} · {formatBiasTag(item.bias, item.biasScore)}
              </Text>
              <Text style={styles.omittedText}>{item.context}</Text>
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quellen-Matrix ({sortedArticles.length})</Text>
          <Text style={styles.sectionHint}>
            Sortiert von links (-2) nach rechts (+2). Bewertung aus config/sources.json.
          </Text>
          {sortedArticles.map((article) => (
            <SourceCard key={`${article.sourceId}-${article.url}`} article={article} />
          ))}
        </View>

        <Pressable
          onPress={() => setAuditOpen((value) => !value)}
          style={({ pressed }) => [styles.auditToggle, pressed && styles.pressed]}>
          <Text style={styles.auditToggleText}>Nachvollziehbarkeit & Audit</Text>
          <Text style={styles.auditToggleIcon}>{auditOpen ? '−' : '+'}</Text>
        </Pressable>

        {auditOpen ? <AuditDetails story={story} model={model} /> : null}

        <Text style={styles.disclaimer}>
          ClearNews bewertet keine Meinungen. Bias-Scores, Eigentümer und Faktentreue sind
          feste Konfigurationswerte; Quoten werden deterministisch in TypeScript berechnet.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function SourceCard({ article }: { article: ArticlePerspective }) {
  const biasColor = BiasColors[article.bias];
  const factualityColor = FactualityColors[article.factuality];

  return (
    <View style={styles.sourceCard}>
      <View style={styles.sourceTop}>
        <View
          style={[
            styles.biasTag,
            { backgroundColor: `${biasColor}22`, borderColor: `${biasColor}88` },
          ]}>
          <Text style={[styles.biasTagText, { color: biasColor }]}>
            {formatBiasTag(article.bias, article.biasScore)}
          </Text>
        </View>
        <Text style={styles.sourceName}>{article.sourceName}</Text>
      </View>

      <Text style={styles.sourceTitle}>{article.title}</Text>

      <View style={styles.sourceMetaRow}>
        <Text style={styles.sourceMetaLabel}>Eigentümer</Text>
        <Text style={styles.sourceMetaValue}>{article.ownership}</Text>
      </View>

      <View style={styles.sourceMetaRow}>
        <Text style={styles.sourceMetaLabel}>Faktentreue</Text>
        <View style={[styles.factualityBadge, { backgroundColor: `${factualityColor}22` }]}>
          <Text style={[styles.factualityText, { color: factualityColor }]}>
            {formatFactuality(article.factuality)}
          </Text>
        </View>
      </View>

      <Text style={styles.framingLabel}>Framing-Notiz</Text>
      <Text style={styles.framingText}>{article.framingNote}</Text>

      <Pressable
        onPress={() => {
          void Linking.openURL(article.url).catch(() => undefined);
        }}
        style={({ pressed }) => [styles.sourceLink, pressed && styles.pressed]}>
        <Text style={styles.sourceLinkText}>Originalartikel öffnen</Text>
      </Pressable>
    </View>
  );
}

function AuditDetails({ story, model }: { story: StoryCluster; model: string }) {
  return (
    <View style={styles.auditBox}>
      <Text style={styles.auditTitle}>Nachvollziehbarkeit & Audit</Text>
      <Text style={styles.auditText}>KI-Modell: {model}</Text>
      <Text style={styles.auditText}>Story-ID: {story.id}</Text>
      <Text style={styles.auditText}>
        Berechnung: leftPercent = 100 × Quellen mit biasScore &lt; 0 / sourceCount;
        centerPercent = 100 × Quellen mit biasScore = 0 / sourceCount; rightPercent = 100 ×
        Quellen mit biasScore &gt; 0 / sourceCount. Die Werte werden in TypeScript gerundet
        berechnet, nicht von der KI geschätzt.
      </Text>

      <Text style={styles.auditSubtitle}>Artikel-IDs & Zeitstempel</Text>
      {story.articles.map((article, index) => (
        <View key={`${article.sourceId}-${index}`} style={styles.auditRow}>
          <Text style={styles.auditId}>
            {article.sourceId} · {formatBiasTag(article.bias, article.biasScore)}
          </Text>
          <Text style={styles.auditMeta}>{formatDateTime(article.publishedAt)}</Text>
          <Text style={styles.auditUrl} numberOfLines={1}>
            {article.url}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: NewsColors.background,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: NewsSpacing.lg,
    paddingVertical: NewsSpacing.md,
    borderBottomWidth: 1,
    borderBottomColor: NewsColors.border,
  },
  backButton: {
    paddingVertical: NewsSpacing.xs,
    paddingRight: NewsSpacing.md,
  },
  backButtonText: {
    color: NewsColors.link,
    fontSize: 15,
    fontWeight: '700',
  },
  navActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: NewsSpacing.sm,
  },
  iconButton: {
    minWidth: 38,
    height: 34,
    paddingHorizontal: NewsSpacing.sm,
    borderRadius: NewsRadius.pill,
    borderWidth: 1,
    borderColor: NewsColors.border,
    backgroundColor: NewsColors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonActive: {
    borderColor: 'rgba(245, 158, 11, 0.6)',
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
  },
  iconText: {
    color: NewsColors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  iconTextActive: {
    color: NewsColors.blindspot,
    fontSize: 16,
  },
  pressed: {
    opacity: 0.7,
  },
  content: {
    padding: NewsSpacing.lg,
    paddingBottom: NewsSpacing.xxl,
    gap: NewsSpacing.lg,
  },
  metaRow: {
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
  title: {
    color: NewsColors.textPrimary,
    fontSize: 26,
    lineHeight: 33,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  summary: {
    color: '#CBD5E1',
    fontSize: 15,
    lineHeight: 23,
  },
  actionRow: {
    flexDirection: 'row',
    gap: NewsSpacing.sm,
  },
  actionButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: NewsSpacing.md,
    borderRadius: NewsRadius.medium,
    borderWidth: 1,
    borderColor: NewsColors.border,
    backgroundColor: NewsColors.card,
  },
  actionButtonActive: {
    borderColor: 'rgba(245, 158, 11, 0.6)',
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
  },
  actionButtonText: {
    color: NewsColors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  actionButtonTextActive: {
    color: NewsColors.blindspot,
  },
  section: {
    gap: NewsSpacing.sm,
  },
  sectionTitle: {
    color: NewsColors.textPrimary,
    fontSize: 18,
    fontWeight: '800',
  },
  sectionHint: {
    color: NewsColors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  bulletRow: {
    flexDirection: 'row',
    gap: NewsSpacing.sm,
  },
  bullet: {
    color: NewsColors.link,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '800',
  },
  bulletText: {
    flex: 1,
    color: '#CBD5E1',
    fontSize: 14,
    lineHeight: 21,
  },
  bulletSource: {
    color: NewsColors.textSecondary,
    fontSize: 12,
  },
  omittedBox: {
    padding: NewsSpacing.lg,
    borderRadius: NewsRadius.large,
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    gap: NewsSpacing.md,
  },
  omittedTitle: {
    color: NewsColors.blindspot,
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 21,
  },
  omittedItem: {
    gap: NewsSpacing.xs,
  },
  omittedSource: {
    color: NewsColors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  omittedText: {
    color: '#CBD5E1',
    fontSize: 13,
    lineHeight: 19,
  },
  sourceCard: {
    marginTop: NewsSpacing.sm,
    padding: NewsSpacing.lg,
    borderRadius: NewsRadius.large,
    backgroundColor: NewsColors.card,
    borderWidth: 1,
    borderColor: NewsColors.border,
    gap: NewsSpacing.sm,
  },
  sourceTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: NewsSpacing.sm,
  },
  biasTag: {
    paddingHorizontal: NewsSpacing.sm,
    paddingVertical: 3,
    borderRadius: NewsRadius.pill,
    borderWidth: 1,
  },
  biasTagText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  sourceName: {
    color: NewsColors.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  sourceTitle: {
    color: NewsColors.textPrimary,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
  },
  sourceMetaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: NewsSpacing.sm,
  },
  sourceMetaLabel: {
    width: 82,
    color: NewsColors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingTop: 2,
  },
  sourceMetaValue: {
    flex: 1,
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 18,
  },
  factualityBadge: {
    paddingHorizontal: NewsSpacing.sm,
    paddingVertical: 2,
    borderRadius: NewsRadius.pill,
  },
  factualityText: {
    fontSize: 10,
    fontWeight: '800',
  },
  framingLabel: {
    color: NewsColors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginTop: NewsSpacing.xs,
  },
  framingText: {
    color: '#CBD5E1',
    fontSize: 13,
    lineHeight: 19,
  },
  sourceLink: {
    marginTop: NewsSpacing.xs,
    alignSelf: 'flex-start',
    paddingHorizontal: NewsSpacing.md,
    paddingVertical: NewsSpacing.sm,
    borderRadius: NewsRadius.pill,
    backgroundColor: 'rgba(59, 130, 246, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.4)',
  },
  sourceLinkText: {
    color: NewsColors.link,
    fontSize: 12,
    fontWeight: '700',
  },
  auditToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: NewsSpacing.lg,
    borderRadius: NewsRadius.medium,
    borderWidth: 1,
    borderColor: NewsColors.border,
    backgroundColor: NewsColors.card,
  },
  auditToggleText: {
    color: NewsColors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  auditToggleIcon: {
    color: NewsColors.link,
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 22,
  },
  auditBox: {
    padding: NewsSpacing.lg,
    borderRadius: NewsRadius.large,
    backgroundColor: NewsColors.mutedSurface,
    borderWidth: 1,
    borderColor: NewsColors.border,
    gap: NewsSpacing.sm,
  },
  auditTitle: {
    color: NewsColors.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  auditText: {
    color: NewsColors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  auditSubtitle: {
    color: NewsColors.textPrimary,
    fontSize: 12,
    fontWeight: '800',
    marginTop: NewsSpacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  auditRow: {
    paddingTop: NewsSpacing.sm,
    borderTopWidth: 1,
    borderTopColor: NewsColors.border,
    gap: 2,
  },
  auditId: {
    color: NewsColors.link,
    fontSize: 12,
    fontWeight: '700',
  },
  auditMeta: {
    color: NewsColors.textSecondary,
    fontSize: 11,
  },
  auditUrl: {
    color: NewsColors.textSecondary,
    fontSize: 10,
  },
  disclaimer: {
    color: NewsColors.textSecondary,
    fontSize: 11,
    lineHeight: 17,
    textAlign: 'center',
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: NewsSpacing.xl,
    gap: NewsSpacing.sm,
  },
  notFoundTitle: {
    color: NewsColors.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  notFoundText: {
    color: NewsColors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  primaryButton: {
    marginTop: NewsSpacing.sm,
    paddingHorizontal: NewsSpacing.lg,
    paddingVertical: NewsSpacing.md,
    borderRadius: NewsRadius.pill,
    backgroundColor: NewsColors.link,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
