import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BiasColors,
  FactualityColors,
  NewsColors,
  NewsRadius,
  NewsSpacing,
} from '@/constants/newsTheme';
import { SOURCES, useNewsStore } from '@/services/newsStore';
import {
  formatBiasTag,
  formatDateTime,
  formatFactuality,
  getAuditStatusLabel,
  sortSourcesByBias,
} from '@/utils/story';

export default function AuditScreen() {
  const router = useRouter();
  const { audit } = useNewsStore();
  const sortedSources = sortSourcesByBias(SOURCES);

  const statusColor = audit
    ? audit.status === 'success'
      ? NewsColors.success
      : audit.status === 'failed'
        ? NewsColors.danger
        : NewsColors.warning
    : NewsColors.warning;

  const successfulSources = audit ? Math.max(0, SOURCES.length - audit.failedFeeds.length) : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.navBar}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
          <Text style={styles.backButtonText}>‹ Zurück</Text>
        </Pressable>
        <Text style={styles.navTitle}>Transparenz</Text>
        <View style={styles.navSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View>
          <Text style={styles.title}>System-Status</Text>
          <Text style={styles.subtitle}>
            Letzter Pipeline-Lauf, Feed-Fehler und die feste Bewertungsbasis aller Medien.
          </Text>
        </View>

        <View style={styles.statusCard}>
          <View style={styles.statusHeader}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.statusValue, { color: statusColor }]}>
              {audit ? getAuditStatusLabel(audit.status) : 'Kein Audit-Log verfügbar'}
            </Text>
          </View>

          {audit ? (
            <>
              <StatusRow label="Lauf-ID" value={audit.runId} />
              <StatusRow label="Abgeschlossen" value={formatDateTime(audit.finishedAt)} />
              <StatusRow label="Dauer" value={`${audit.durationMs} ms`} />
              <StatusRow label="KI-Modell" value={audit.model} />
              <StatusRow label="Quellen geprüft" value={`${SOURCES.length}`} />
              <StatusRow label="Quellen erfolgreich" value={`${successfulSources}`} />
              <StatusRow label="Artikel" value={`${audit.articleCount}`} />
              <StatusRow label="Stories" value={`${audit.storyCount}`} />
              <StatusRow label="Feed geschrieben" value={audit.feedWritten ? 'Ja' : 'Nein'} />
            </>
          ) : null}
        </View>

        {audit && audit.failedFeeds.length > 0 ? (
          <View style={styles.problemCard}>
            <Text style={styles.problemTitle}>Feed-Fehler ({audit.failedFeeds.length})</Text>
            {audit.failedFeeds.map((feed) => (
              <View key={feed.sourceId} style={styles.problemRow}>
                <Text style={styles.problemSource}>{feed.sourceName}</Text>
                <Text style={styles.problemText}>{feed.error}</Text>
                <Text style={styles.problemUrl} numberOfLines={1}>
                  {feed.url}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {audit && audit.warnings.length > 0 ? (
          <View style={styles.problemCard}>
            <Text style={styles.problemTitle}>Warnungen ({audit.warnings.length})</Text>
            {audit.warnings.map((warning, index) => (
              <Text key={`${warning}-${index}`} style={styles.problemText}>
                • {warning}
              </Text>
            ))}
          </View>
        ) : null}

        {audit?.error ? (
          <View style={styles.problemCard}>
            <Text style={styles.problemTitle}>Fehlermeldung</Text>
            <Text style={styles.problemText}>{audit.error}</Text>
          </View>
        ) : null}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Bewertungsbasis: {SOURCES.length} Medien</Text>
          <Text style={styles.sectionText}>
            Bias-Score, Eigentümerstruktur und Faktentreue sind fest in config/sources.json
            hinterlegt und werden nicht von der KI geschätzt.
          </Text>
        </View>

        <View style={styles.scaleCard}>
          <Text style={styles.scaleTitle}>Bias-Skala</Text>
          <View style={styles.scaleRow}>
            <ScaleItem color={NewsColors.left} label="Links" value="-2" />
            <ScaleItem color={BiasColors.center_left} label="Mitte-Links" value="-1" />
            <ScaleItem color={NewsColors.center} label="Mitte" value="0" />
            <ScaleItem color={BiasColors.center_right} label="Mitte-Rechts" value="+1" />
            <ScaleItem color={NewsColors.right} label="Rechts" value="+2" />
          </View>
        </View>

        {sortedSources.map((source) => {
          const biasColor = BiasColors[source.bias];
          const factualityColor = FactualityColors[source.factuality];
          return (
            <View key={source.id} style={styles.sourceCard}>
              <View style={styles.sourceTop}>
                <Text style={styles.sourceName}>{source.name}</Text>
                <View
                  style={[
                    styles.biasTag,
                    { backgroundColor: `${biasColor}22`, borderColor: `${biasColor}88` },
                  ]}>
                  <Text style={[styles.biasTagText, { color: biasColor }]}>
                    {formatBiasTag(source.bias, source.biasScore)}
                  </Text>
                </View>
              </View>

              <View style={styles.sourceMetaRow}>
                <Text style={styles.sourceMetaLabel}>Eigentümer</Text>
                <Text style={styles.sourceMetaValue}>{source.ownership}</Text>
              </View>

              <View style={styles.sourceMetaRow}>
                <Text style={styles.sourceMetaLabel}>Faktentreue</Text>
                <View style={[styles.factualityBadge, { backgroundColor: `${factualityColor}22` }]}>
                  <Text style={[styles.factualityText, { color: factualityColor }]}>
                    {formatFactuality(source.factuality)}
                  </Text>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statusRow}>
      <Text style={styles.statusLabel}>{label}</Text>
      <Text style={styles.statusRowValue}>{value}</Text>
    </View>
  );
}

function ScaleItem({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <View style={styles.scaleItem}>
      <View style={[styles.scaleDot, { backgroundColor: color }]} />
      <Text style={styles.scaleLabel}>{label}</Text>
      <Text style={styles.scaleValue}>{value}</Text>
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
  navTitle: {
    color: NewsColors.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  navSpacer: {
    width: 52,
  },
  pressed: {
    opacity: 0.7,
  },
  content: {
    padding: NewsSpacing.lg,
    paddingBottom: NewsSpacing.xxl,
    gap: NewsSpacing.lg,
  },
  title: {
    color: NewsColors.textPrimary,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    color: NewsColors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: NewsSpacing.xs,
  },
  statusCard: {
    padding: NewsSpacing.lg,
    borderRadius: NewsRadius.large,
    backgroundColor: NewsColors.card,
    borderWidth: 1,
    borderColor: NewsColors.border,
    gap: NewsSpacing.sm,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: NewsSpacing.sm,
    marginBottom: NewsSpacing.xs,
  },
  statusDot: {
    width: 9,
    height: 9,
    borderRadius: NewsRadius.pill,
  },
  statusValue: {
    fontSize: 16,
    fontWeight: '800',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: NewsSpacing.md,
    paddingTop: NewsSpacing.sm,
    borderTopWidth: 1,
    borderTopColor: NewsColors.border,
  },
  statusLabel: {
    width: 150,
    color: NewsColors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  statusRowValue: {
    flex: 1,
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  problemCard: {
    padding: NewsSpacing.lg,
    borderRadius: NewsRadius.large,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    gap: NewsSpacing.sm,
  },
  problemTitle: {
    color: NewsColors.danger,
    fontSize: 14,
    fontWeight: '800',
  },
  problemRow: {
    gap: 2,
  },
  problemSource: {
    color: NewsColors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  problemText: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 18,
  },
  problemUrl: {
    color: NewsColors.textSecondary,
    fontSize: 10,
  },
  sectionHeader: {
    gap: NewsSpacing.xs,
  },
  sectionTitle: {
    color: NewsColors.textPrimary,
    fontSize: 18,
    fontWeight: '800',
  },
  sectionText: {
    color: NewsColors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  scaleCard: {
    padding: NewsSpacing.lg,
    borderRadius: NewsRadius.medium,
    backgroundColor: NewsColors.mutedSurface,
    borderWidth: 1,
    borderColor: NewsColors.border,
    gap: NewsSpacing.sm,
  },
  scaleTitle: {
    color: NewsColors.textPrimary,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  scaleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: NewsSpacing.md,
  },
  scaleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: NewsSpacing.xs,
  },
  scaleDot: {
    width: 7,
    height: 7,
    borderRadius: NewsRadius.pill,
  },
  scaleLabel: {
    color: NewsColors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  scaleValue: {
    color: NewsColors.textPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  sourceCard: {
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
    justifyContent: 'space-between',
    gap: NewsSpacing.sm,
  },
  sourceName: {
    flex: 1,
    color: NewsColors.textPrimary,
    fontSize: 15,
    fontWeight: '800',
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
});
