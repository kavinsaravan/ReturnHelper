import React, {useState} from 'react';
import {Linking} from 'react-native';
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
      <Title>Return details</Title>
      <Status status={item.status} mode={item.mode} />
      {(error || localError) && <Notice message={localError || error || ''} />}
      {refreshError && (
        <Notice
          message={refreshError}
          onRetry={() => dispatch(refreshReturns())}
        />
      )}

      <Card>
        <Copy>
          {item.retailer} · Order {item.orderId}
        </Copy>
        <Copy>{item.productName || 'Product not specified'}</Copy>
        <Copy>Buyer: {item.customerEmail || 'Not provided'}</Copy>
        <Copy>Instruction: {item.instruction}</Copy>
        {item.amount !== undefined && (
          <Copy>Order amount: ${item.amount.toFixed(2)}</Copy>
        )}
        {item.confirmationNumber && (
          <Copy>Confirmation: {item.confirmationNumber}</Copy>
        )}
      </Card>
      {item.mode === 'demo' && (
        <Notice message="DEMO ONLY. No retailer return, usable postage, or courier pickup is created." />
      )}
      {item.status === 'pending' && (
        <Card>
          <Copy>
            Confirm the order and instruction above. Live processing may submit
            a retailer return. Labels and courier pickups can involve provider
            fees; pickup requires a separate booking.
          </Copy>
          <Button
            title="Edit order details"
            secondary
            disabled={busy}
            onPress={() =>
              navigation.navigate('EmailInput', {returnId: item.id})
            }
          />
          <Button
            title="Confirm and start return"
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
            <Copy>Add tracking details from your shipping label</Copy>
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
          <Copy>
            {item.carrier} · {item.trackingNumber}
          </Copy>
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
          <Copy>{item.returnInstructions}</Copy>
        </Card>
      )}
      {item.mode === 'live' &&
        item.trackingNumber &&
        !item.pickupConfirmation && (
          <Card>
            <Copy>Schedule courier pickup</Copy>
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
          <Copy>Pickup confirmed: {item.pickupScheduled}</Copy>
          <Copy>Booking: {item.pickupConfirmation}</Copy>
        </Card>
      )}
      <Card>
        <Copy>Progress timeline</Copy>
        {item.progressSteps.length ? (
          item.progressSteps.map((step, index) => (
            <Copy key={`${index}-${step.timestamp}`}>
              {step.completed ? '✓' : '○'} {step.title}: {step.description}
              {'\n'}
              {new Date(step.timestamp).toLocaleString()}
            </Copy>
          ))
        ) : (
          <Copy>Awaiting your confirmation.</Copy>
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
