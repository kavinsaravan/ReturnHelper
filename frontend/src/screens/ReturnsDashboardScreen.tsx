import React, {useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {StackNavigationProp} from '@react-navigation/stack';
import type {RootStackParamList} from '../../App';
import {
  Page,
  Title,
  Copy,
  Card,
  Button,
  Notice,
  Loading,
  Eyebrow,
  Icon,
  colors,
} from '../components/UI';
import ReturnCard from '../components/ReturnCard';
import {refreshReturns} from '../store';
import {useAppDispatch, useAppSelector} from '../store/hooks';
const filters = ['All returns', 'Open returns', 'Ready to ship'] as const;
export default function ReturnsDashboardScreen() {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const {items, loading, refreshError} = useAppSelector((s) => s.returns);
  const [filter, setFilter] = useState<(typeof filters)[number]>('All returns');
  const visible = items.filter(
    (item) =>
      filter === 'All returns' ||
      (filter === 'Ready to ship'
        ? item.status === 'completed'
        : item.status !== 'completed'),
  );
  return (
    <Page>
      <View style={styles.heading}>
        <View style={styles.headingCopy}>
          <Eyebrow>EVERY STEP, IN ONE PLACE</Eyebrow>
          <Title>My returns</Title>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Refresh returns"
          accessibilityState={{disabled: loading}}
          disabled={loading}
          onPress={() => dispatch(refreshReturns())}
          style={styles.refresh}
        >
          <Icon name="refresh-cw" size={19} />
        </TouchableOpacity>
      </View>
      <Copy>Keep an eye on what’s going back.</Copy>
      {refreshError && (
        <Notice
          message={refreshError}
          onRetry={() => dispatch(refreshReturns())}
        />
      )}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
      >
        {filters.map((label) => (
          <TouchableOpacity
            key={label}
            accessibilityRole="button"
            accessibilityState={{selected: filter === label}}
            onPress={() => setFilter(label)}
            style={[styles.filter, filter === label && styles.selectedFilter]}
          >
            <Text
              style={[
                styles.filterText,
                filter === label && styles.selectedText,
              ]}
            >
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      {loading && <Loading />}
      <Text style={styles.count}>
        {visible.length} {visible.length === 1 ? 'RETURN' : 'RETURNS'}
      </Text>
      {!visible.length && !loading && (
        <Card>
          <View style={styles.empty}>
            <Icon name="inbox" size={28} />
          </View>
          <Copy>
            {items.length
              ? 'Nothing here just yet. Try another view to see your returns.'
              : 'No returns yet. Paste an order email to get started.'}
          </Copy>
        </Card>
      )}
      {visible.map((item) => (
        <ReturnCard
          key={item.id}
          item={item}
          onPress={() =>
            navigation.navigate('ReturnDetails', {returnId: item.id})
          }
        />
      ))}
      <Button
        title="Start a return"
        onPress={() => navigation.navigate('EmailInput')}
        icon="plus"
      />
    </Page>
  );
}
const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  headingCopy: {flex: 1},
  refresh: {
    width: 46,
    height: 46,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filters: {gap: 8, paddingVertical: 2},
  filter: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: '#EAF0E6',
    minHeight: 44,
    justifyContent: 'center',
  },
  selectedFilter: {backgroundColor: colors.dark},
  filterText: {
    fontSize: 11,
    lineHeight: 17,
    color: colors.muted,
    fontWeight: '600',
  },
  selectedText: {color: '#FFFFFF'},
  count: {
    fontSize: 10,
    letterSpacing: 1.4,
    color: colors.muted,
    fontWeight: '600',
    marginTop: 4,
  },
  empty: {
    padding: 16,
    alignSelf: 'center',
    backgroundColor: colors.soft,
    borderRadius: 20,
  },
});
