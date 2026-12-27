import React, {useState} from 'react';
import {Linking, View, Text, StyleSheet} from 'react-native';
import {useRoute, RouteProp, useNavigation} from '@react-navigation/native';
import type {StackNavigationProp} from '@react-navigation/stack';
import type {RootStackParamList} from '../../App';
import {
  Page,
  Title,
  Copy,
  Card,
  Button,
  Notice,
  Status,
  Field,
  Loading,
  Eyebrow,
  SectionTitle,
  RetailerMark,
  Detail,
  Icon,
  colors,
} from '../components/UI';
import {refreshReturns, performAction} from '../store';
import {useAppDispatch, useAppSelector} from '../store/hooks';
import {openLabel} from '../api/client';
import retailers from '../../../shared/retailers.json';
export default function ReturnDetailsScreen() {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'ReturnDetails'>>();
  const dispatch = useAppDispatch();
  const {items, error, refreshError, busy, loading} = useAppSelector(
    (s) => s.returns,
  );
  const item = items.find((r) => r.id === route.params.returnId);
  const [localError, setError] = useState('');
  const [address, setAddress] = useState('');
  const [date, setDate] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [labelUrl, setLabelUrl] = useState('');
  const [booking, setBooking] = useState(false);
  const [trackingCarrier, setTrackingCarrier] = useState(item?.carrier || '');
  const [trackingNumber, setTrackingNumber] = useState(
    item?.trackingNumber || '',
  );
  const [trackingUrl, setTrackingUrl] = useState(item?.trackingUrl || '');
  const action = async (operation: string, payload?: object) => {
    setError('');
    try {
      await dispatch(
        performAction({id: route.params.returnId, operation, payload}),
      ).unwrap();
    } catch {
      /* Stored error is displayed. */
    }
  };
  const open = async (url?: string) => {
    try {
      if (!url || !url.startsWith('https://')) {
        throw new Error('No safe link available.');
      }
      await Linking.openURL(url);
    } catch (e) {
      setError(String(e));
    }
  };
  if (!item) {
    return (
      <Page>
        <Title>Return details</Title>
        {loading ? (
          <Loading />
        ) : (
          <Notice
            message={
              error || refreshError || 'Return not found in local history.'
            }
            onRetry={() => dispatch(refreshReturns())}
          />
        )}
      </Page>
    );
  }
  if (!retailers.some((r) => r.name === item.retailer)) {
    return (
      <Page>
        <Title>Unsupported retailer</Title>
        <Notice message="Only Amazon, Target, and Walmart are supported. This historical return cannot be processed." />
        {item.status === 'pending' && (
          <Button
            title="Edit order details"
            onPress={() =>
              navigation.navigate('EmailInput', {returnId: item.id})
            }
          />
        )}
      </Page>
    );
  }
  return (
    <Page>
      <View style={styles.intro}>
        <Eyebrow>YOUR RETURN, AT A GLANCE</Eyebrow>
        <Title>Return details</Title>
      </View>
      <Status status={item.status} mode={item.mode} />
      {(error || localError) && <Notice message={localError || error || ''} />}
      {refreshError && (
        <Notice
          message={refreshError}
          onRetry={() => dispatch(refreshReturns())}
        />
      )}

      <Card>
        <View style={styles.orderHeading}>
          <RetailerMark name={item.retailer} />
          <View style={styles.orderSummary}>
            <Text style={styles.retailer}>{item.retailer}</Text>
            <Text style={styles.product}>
              {item.productName || 'Product not specified'}
            </Text>
          </View>
          <Icon name="package" size={20} color={colors.muted} />
        </View>
        <View style={styles.divider} />
        <Detail label="Order number" value={item.orderId} />
        <Detail label="Buyer" value={item.customerEmail || 'Not provided'} />
        <Detail label="Return instruction" value={item.instruction} />
        {item.amount !== undefined && (
          <Detail label="Order amount" value={`$${item.amount.toFixed(2)}`} />
        )}
        {item.confirmationNumber && (
          <Detail label="Confirmation" value={item.confirmationNumber} />
        )}
      </Card>
      {item.mode === 'demo' && (
        <Notice
          tone="info"
          message="DEMO ONLY. No retailer return, usable postage, or courier pickup is created."
        />
      )}
      {item.status === 'pending' && (
        <Card>
          <SectionTitle>One last check</SectionTitle>
          <Copy>
            Confirm the order and instruction above. Live processing may submit
            a retailer return. Labels and courier pickups can involve provider
            fees; pickup requires a separate booking.
          </Copy>
          <Button
            title="Edit order details"
            icon="edit-3"
            secondary
            disabled={busy}
            onPress={() =>
              navigation.navigate('EmailInput', {returnId: item.id})
            }
          />
          <Button
            title="Confirm and start return"
            icon="arrow-right"
            disabled={busy}
            onPress={() => action('confirm', {revision: item.revision || 0})}
          />
        </Card>
      )}
      {item.status === 'processing' && (
        <Loading label="Processing your return. Progress is saved automatically." />
      )}
      {item.actionRequired && <Notice message={item.actionRequired} />}
      {item.errorMessage && <Notice message={item.errorMessage} />}
      {(item.status === 'failed' || item.status === 'action_required') && (
        <>
          <Button
            title="Retry processing"
            icon="refresh-cw"
            disabled={busy}
            onPress={() => action('retry')}
          />
          <Button
            title="Open retailer portal"
            secondary
            onPress={() =>
              open(retailers.find((r) => r.name === item.retailer)?.portalUrl)
            }
          />
          <Card>
            <SectionTitle>Finish on the retailer site</SectionTitle>
            <Copy>
              Already completed the return on the retailer site? Record its
              actual confirmation here before retrying.
            </Copy>
            <Field
              label="Retailer confirmation number"
              value={confirmation}
              onChangeText={setConfirmation}
            />
            <Field
              label="Shipping label URL (HTTPS, optional)"
              value={labelUrl}
              onChangeText={setLabelUrl}
            />
            <Button
              title="Save retailer confirmation"
              disabled={busy || !confirmation.trim()}
              onPress={() =>
                action('received', {
                  confirmationNumber: confirmation,
                  shippingLabelUrl: labelUrl,
                })
              }
            />
          </Card>
        </>
      )}
      {item.shippingLabelUrl && (
        <Button
          title="Download shipping label"
          icon="download"
          onPress={async () => {
            try {
              await openLabel(item);
            } catch (e) {
              setError(String(e));
            }
          }}
        />
      )}
      {item.mode === 'live' &&
        item.confirmationNumber &&
        item.shippingLabelUrl &&
        item.status !== 'processing' &&
        !item.pickupConfirmation &&
        (!item.trackingNumber || !item.carrier || !item.trackingUrl) && (
          <Card>
            <SectionTitle>
              Add tracking details from your shipping label
            </SectionTitle>
            <Copy>
              Use the retailer or carrier’s existing label. Enter its tracking
              details to enable shipment tracking and courier pickup.
            </Copy>
            <Field
              label="Carrier"
              value={trackingCarrier}
              onChangeText={setTrackingCarrier}
            />
            <Field
              label="Tracking number"
              value={trackingNumber}
              onChangeText={setTrackingNumber}
            />
            <Field
              label="Tracking URL (HTTPS)"
              value={trackingUrl}
              onChangeText={setTrackingUrl}
            />
            <Button
              title="Save shipping details"
              icon="check"
              disabled={
                busy ||
                !trackingCarrier.trim() ||
                !trackingNumber.trim() ||
                !trackingUrl.trim()
              }
              onPress={() =>
                action('shipping-details', {
                  carrier: trackingCarrier,
                  trackingNumber,
                  trackingUrl,
                })
              }
            />
          </Card>
        )}
      {item.trackingNumber && (
        <Card>
          <SectionTitle>Your shipment</SectionTitle>
          <Detail
            label={item.carrier || 'Tracking number'}
            value={item.trackingNumber}
          />
          {item.shipmentStatus && <Copy>{item.shipmentStatus}</Copy>}
          <Button
            title="Track shipment"
            secondary
            onPress={() => open(item.trackingUrl)}
          />
          <Button
            title="Refresh shipment status"
            secondary
            disabled={busy}
            onPress={() => action('tracking')}
          />
        </Card>
      )}
      {item.returnInstructions && (
        <Card>
          <SectionTitle>Before you send it back</SectionTitle>
          <Copy>{item.returnInstructions}</Copy>
        </Card>
      )}
      {item.mode === 'live' &&
        item.trackingNumber &&
        !item.pickupConfirmation && (
          <Card>
            <SectionTitle>Schedule courier pickup</SectionTitle>
            <Field
              label="Pickup address"
              value={address}
              onChangeText={setAddress}
            />
            <Field
              label="Pickup date and time (ISO, e.g. 2026-12-01T10:00:00-08:00)"
              value={date}
              onChangeText={setDate}
            />
            {booking ? (
              <>
                <Copy>
                  Confirm pickup at {address} on {date}. Your shipping
                  provider’s rates apply.
                </Copy>
                <Button
                  title="Confirm courier booking"
                  disabled={busy}
                  onPress={() => {
                    setBooking(false);
                    action('pickup', {address, date});
                  }}
                />
                <Button
                  title="Cancel booking"
                  secondary
                  onPress={() => setBooking(false)}
                />
              </>
            ) : (
              <Button
                title="Review pickup booking"
                disabled={!address.trim() || isNaN(Date.parse(date))}
                onPress={() => setBooking(true)}
              />
            )}
          </Card>
        )}
      {item.pickupConfirmation && (
        <Card>
          <SectionTitle>Pickup confirmed</SectionTitle>
          <Copy>Pickup confirmed: {item.pickupScheduled}</Copy>
          <Copy>Booking: {item.pickupConfirmation}</Copy>
        </Card>
      )}
      <Card>
        <SectionTitle>Progress timeline</SectionTitle>
        {item.progressSteps.length ? (
          item.progressSteps.map((step, index) => (
            <View key={`${index}-${step.timestamp}`} style={styles.timelineRow}>
              <View style={styles.rail}>
                <View
                  style={[styles.dot, step.completed && styles.completedDot]}
                >
                  {step.completed && (
                    <Icon name="check" size={11} color="#FFFFFF" />
                  )}
                </View>
                {index < item.progressSteps.length - 1 && (
                  <View style={styles.line} />
                )}
              </View>
              <View style={styles.stepCopy}>
                <Text style={styles.stepTitle}>{step.title}</Text>
                <Text style={styles.stepDescription}>{step.description}</Text>
                <Text style={styles.stepDate}>
                  {new Date(step.timestamp).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
            </View>
          ))
        ) : (
          <Copy>Updates will appear here as your return moves along.</Copy>
        )}
      </Card>
      <Button
        title="Refresh return"
        secondary
        disabled={loading}
        onPress={() => dispatch(refreshReturns())}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  intro: {gap: 4},
  orderHeading: {flexDirection: 'row', alignItems: 'center', gap: 12},
  orderSummary: {flex: 1, gap: 4},
  retailer: {fontSize: 11, lineHeight: 16, color: colors.muted},
  product: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: colors.text,
  },
  divider: {height: 1, backgroundColor: colors.border, marginVertical: 2},
  timelineRow: {flexDirection: 'row', gap: 12},
  rail: {width: 20, alignItems: 'center'},
  dot: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C7D5C7',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    marginTop: 2,
  },
  completedDot: {backgroundColor: colors.primary, borderColor: colors.primary},
  line: {
    width: 1,
    flex: 1,
    minHeight: 20,
    backgroundColor: colors.border,
    marginTop: 5,
    marginBottom: -9,
  },
  stepCopy: {flex: 1, gap: 5, paddingBottom: 8},
  stepTitle: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
    color: colors.text,
  },
  stepDescription: {fontSize: 12, lineHeight: 19, color: colors.muted},
  stepDate: {fontSize: 10, lineHeight: 16, color: colors.muted},
});
