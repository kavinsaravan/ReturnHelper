import React from 'react';
import {View, Text, StyleSheet, TouchableOpacity} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {StackNavigationProp} from '@react-navigation/stack';
import type {RootStackParamList} from '../../App';
import {
  Page,
  Title,
  Copy,
  Card,
  Button,
  Eyebrow,
  Icon,
  SectionTitle,
  colors,
} from '../components/UI';
import ReturnCard from '../components/ReturnCard';
import {useAppSelector} from '../store/hooks';

export default function HomeScreen() {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const items = useAppSelector((s) => s.returns.items);
  const active = items.filter((item) => item.status !== 'completed').length;
  const ready = items.filter((item) => item.status === 'completed').length;
  return (
    <Page>
      <View style={styles.intro}>
        <Eyebrow>YOUR RETURN SPACE</Eyebrow>
        <Title>Returns, handled.</Title>
        <Copy>A little less hassle. A little more peace of mind.</Copy>
      </View>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>
              Send it back.{'\n'}Move forward.
            </Text>
            <Text style={styles.heroDescription}>
              From order email to ready to ship, one clear step at a time.
            </Text>
          </View>
          <View style={styles.packageArt} accessible={false}>
            <View style={styles.artRing} />
            <View style={styles.package}>
              <Icon name="package" size={45} color={colors.dark} />
            </View>
            <View style={styles.returnArrow}>
              <Icon name="corner-up-left" size={19} color={colors.dark} />
            </View>
          </View>
        </View>
        <Button
          title="Start a return"
          onPress={() => navigation.navigate('EmailInput')}
          accent
          icon="arrow-up-right"
        />
        <Text style={styles.heroFootnote}>
          You review and confirm before anything starts.
        </Text>
      </View>
      <View style={styles.stats}>
        <View style={styles.stat}>
          <View style={styles.statIcon}>
            <Icon name="rotate-ccw" size={17} />
          </View>
          <Text style={styles.statNumber}>{active}</Text>
          <Text style={styles.statLabel}>Open returns</Text>
        </View>
        <View style={styles.stat}>
          <View style={styles.statIcon}>
            <Icon name="check-circle" size={17} />
          </View>
          <Text style={styles.statNumber}>{ready}</Text>
          <Text style={styles.statLabel}>Ready to ship</Text>
        </View>
      </View>
      <View style={styles.sectionRow}>
        <SectionTitle>Recent returns</SectionTitle>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`My returns (${items.length})`}
          onPress={() => navigation.navigate('ReturnsDashboard')}
          style={styles.viewAll}
        >
          <Text style={styles.link}>View all</Text>
          <Icon name="arrow-right" size={15} />
        </TouchableOpacity>
      </View>
      {items.length ? (
        items
          .slice(0, 2)
          .map((item) => (
            <ReturnCard
              key={item.id}
              item={item}
              onPress={() =>
                navigation.navigate('ReturnDetails', {returnId: item.id})
              }
            />
          ))
      ) : (
        <Card>
          <View style={styles.emptyIcon}>
            <Icon name="inbox" size={24} />
          </View>
          <SectionTitle>A fresh start</SectionTitle>
          <Copy>
            Your returns will appear here. Start with an order email whenever
            you’re ready.
          </Copy>
        </Card>
      )}
      <View style={styles.sectionRow}>
        <SectionTitle>A simpler way back</SectionTitle>
        <Icon name="feather" size={16} />
      </View>
      <Card>
        {[
          [
            '01',
            'Add your order',
            'Paste an email, upload a file, or enter it yourself.',
          ],
          [
            '02',
            'Review & confirm',
            'Check the details. You’re always in control.',
          ],
          [
            '03',
            'Get ready to ship',
            'Follow progress, get your label, and arrange pickup.',
          ],
        ].map(([number, title, description]) => (
          <View key={number} style={styles.step}>
            <Text style={styles.stepNumber}>{number}</Text>
            <View style={styles.stepCopy}>
              <Text style={styles.stepTitle}>{title}</Text>
              <Text style={styles.stepDescription}>{description}</Text>
            </View>
          </View>
        ))}
      </Card>
      <View style={styles.supported}>
        <Icon name="shopping-bag" size={15} color={colors.muted} />
        <Text style={styles.supportedText}>Amazon · Target · Walmart</Text>
      </View>
      <Text style={styles.disclosure}>
        Live returns depend on retailer access and configured integrations. Demo
        returns are clearly marked.
      </Text>
    </Page>
  );
}
const styles = StyleSheet.create({
  intro: {gap: 7},
  hero: {
    backgroundColor: colors.dark,
    borderRadius: 23,
    padding: 22,
    gap: 16,
    overflow: 'hidden',
  },
  heroTop: {flexDirection: 'row', alignItems: 'center', gap: 10},
  heroCopy: {flex: 1, gap: 12},
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 29,
    lineHeight: 34,
    fontWeight: '600',
    letterSpacing: -0.9,
  },
  heroDescription: {color: '#BBD2C3', fontSize: 12, lineHeight: 19},
  heroFootnote: {
    color: '#BDD0C3',
    fontSize: 10,
    lineHeight: 16,
    textAlign: 'center',
  },
  packageArt: {
    width: 84,
    height: 113,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artRing: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 1,
    borderColor: '#3B604D',
  },
  package: {
    width: 77,
    height: 77,
    backgroundColor: '#D9EFAC',
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{rotate: '-10deg'}],
  },
  returnArrow: {
    position: 'absolute',
    bottom: 2,
    right: -4,
    width: 34,
    height: 34,
    backgroundColor: '#F1F6E8',
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: colors.dark,
  },
  stats: {flexDirection: 'row', gap: 12},
  stat: {
    flex: 1,
    backgroundColor: '#EDF2E9',
    borderRadius: 17,
    padding: 16,
    gap: 4,
  },
  statIcon: {position: 'absolute', top: 16, right: 14},
  statNumber: {
    fontSize: 29,
    lineHeight: 35,
    fontWeight: '600',
    color: colors.text,
    letterSpacing: -1,
  },
  statLabel: {fontSize: 11, lineHeight: 17, color: colors.muted},
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 5,
  },
  viewAll: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 12,
  },
  link: {fontSize: 12, color: colors.primary, fontWeight: '600'},
  emptyIcon: {
    backgroundColor: colors.soft,
    borderRadius: 14,
    padding: 12,
    alignSelf: 'flex-start',
  },
  step: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    paddingVertical: 4,
  },
  stepNumber: {
    fontSize: 11,
    color: colors.primary,
    backgroundColor: colors.soft,
    borderRadius: 10,
    padding: 9,
    overflow: 'hidden',
    fontWeight: '700',
  },
  stepCopy: {flex: 1, gap: 4},
  stepTitle: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
    color: colors.text,
  },
  stepDescription: {fontSize: 12, lineHeight: 18, color: colors.muted},
  supported: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 3,
  },
  supportedText: {
    fontSize: 11,
    lineHeight: 17,
    color: colors.muted,
    fontWeight: '500',
  },
  disclosure: {
    fontSize: 10,
    lineHeight: 16,
    color: colors.muted,
    textAlign: 'center',
    marginTop: -7,
  },
});
