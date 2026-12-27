import React from 'react';
import {TouchableOpacity, View, Text, StyleSheet} from 'react-native';
import {colors, Icon, RetailerMark, Status} from './UI';
import type {ReturnRequest} from '../types/ReturnRequest';

export default function ReturnCard({
  item,
  onPress,
}: {
  item: ReturnRequest;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`View ${item.orderId}`}
      accessibilityHint={`${item.retailer}. ${item.productName || 'Order return'}. Opens return details.`}
      onPress={onPress}
      activeOpacity={0.75}
      style={styles.card}
    >
      <View style={styles.heading}>
        <RetailerMark name={item.retailer} />
        <View style={styles.summary}>
          <Text style={styles.retailer}>{item.retailer}</Text>
          <Text style={styles.product} numberOfLines={2}>
            {item.productName || 'Order return'}
          </Text>
        </View>
        <Icon name="chevron-right" size={18} color={colors.muted} />
      </View>
      <View style={styles.footer}>
        <Status status={item.status} mode={item.mode} />
        <Text style={styles.order} numberOfLines={1}>
          #{item.orderId}
        </Text>
      </View>
      {item.shipmentStatus && (
        <Text style={styles.shipment}>{item.shipmentStatus}</Text>
      )}
    </TouchableOpacity>
  );
}
const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 17,
    gap: 16,
  },
  heading: {flexDirection: 'row', alignItems: 'center', gap: 12},
  summary: {flex: 1, gap: 4},
  retailer: {fontSize: 11, color: colors.muted, fontWeight: '500'},
  product: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
    fontWeight: '600',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#F0F3ED',
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  order: {fontSize: 10, color: colors.muted, flex: 1, textAlign: 'right'},
  shipment: {fontSize: 12, lineHeight: 18, color: colors.muted},
});
