import React from 'react';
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
  Status,
  Loading,
} from '../components/UI';
import {refreshReturns} from '../store';
import {useAppDispatch, useAppSelector} from '../store/hooks';
export default function ReturnsDashboardScreen() {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const {items, loading, refreshError} = useAppSelector((s) => s.returns);
  return (
    <Page>
      <Title>My returns</Title>
      {refreshError && (
        <Notice
          message={refreshError}
          onRetry={() => dispatch(refreshReturns())}
        />
      )}
      {loading && <Loading />}
      <Button
        title="Refresh returns"
        onPress={() => dispatch(refreshReturns())}
        disabled={loading}
        secondary
      />
      {!items.length && !loading && (
        <Card>
          <Copy>No returns yet. Paste an order email to get started.</Copy>
        </Card>
      )}
      {items.map((item) => (
        <Card key={item.id}>
          <Copy>
            {item.retailer} · {item.orderId}
          </Copy>
          <Copy>{item.productName || 'Order return'}</Copy>
          <Status status={item.status} mode={item.mode} />
          {item.shipmentStatus && <Copy>{item.shipmentStatus}</Copy>}
          <Button
            title={`View ${item.orderId}`}
            secondary
            onPress={() =>
              navigation.navigate('ReturnDetails', {returnId: item.id})
            }
          />
        </Card>
      ))}
      <Button
        title="Start a return"
        onPress={() => navigation.navigate('EmailInput')}
      />
    </Page>
  );
}
