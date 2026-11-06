import React, {useRef, useState} from 'react';
import {Switch, Text, View} from 'react-native';
import {useNavigation, useRoute, RouteProp} from '@react-navigation/native';
import type {StackNavigationProp} from '@react-navigation/stack';
import type {RootStackParamList} from '../../App';
import {
  Page,
  Title,
  Copy,
  Card,
  Button,
  Field,
  Notice,
  Loading,
} from '../components/UI';
import {api} from '../api/client';
import {createReturn, performAction} from '../store';
import {useAppDispatch, useAppSelector} from '../store/hooks';
import {pickEmail} from '../services/filePicker';
import retailers from '../../../shared/retailers.json';
import type {
  OrderDetails,
  ReturnInitiationRequest,
} from '../types/ReturnRequest';
export default function EmailInputScreen() {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const dispatch = useAppDispatch();
  const route = useRoute<RouteProp<RootStackParamList, 'EmailInput'>>();
  const {busy, error, items} = useAppSelector((s) => s.returns);
  const existing = items.find(
    (item) => item.id === route.params?.returnId && item.status === 'pending',
  );
  const [email, setEmail] = useState('');
  const [useAI, setUseAI] = useState(false);
  const [demo, setDemo] = useState(existing?.mode === 'demo');
  const [parsing, setParsing] = useState(false);
  const [localError, setError] = useState('');
  const [details, setDetails] = useState<OrderDetails | null>(existing || null);
  const [instruction, setInstruction] = useState(
    existing?.instruction || 'return this',
  );
  const requestRef = useRef<{fingerprint: string; key: string} | null>(null);
  const patch = (key: keyof OrderDetails, value: string) =>
    setDetails((d) => ({...d!, [key]: value}));
  const parse = async () => {
    setParsing(true);
    setError('');
    try {
      setDetails(await api.parse(email, useAI));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not parse email.');
    } finally {
      setParsing(false);
    }
  };
  const upload = async () => {
    try {
      const text = await pickEmail();
      if (text !== null) {
        setEmail(text);
        setDetails(null);
        setError('');
      }
    } catch (e) {
      setError(String(e));
    }
  };
  const save = async () => {
    if (!details) {
      return;
    }
    setError('');
    try {
      if (existing) {
        await dispatch(
          performAction({
            id: existing.id,
            operation: 'edit',
            payload: {orderDetails: details, instruction},
          }),
        ).unwrap();
        navigation.navigate('ReturnDetails', {returnId: existing.id});
        return;
      }
      const payload: ReturnInitiationRequest = {
        orderDetails: {
          orderId: details.orderId,
          retailer: details.retailer,
          productName: details.productName,
          amount: details.amount,
          customerEmail: details.customerEmail,
          purchaseDate: details.purchaseDate,
        },
        instruction,
        mode: demo ? 'demo' : 'live',
      };
      const fingerprint = JSON.stringify(payload);
      if (requestRef.current?.fingerprint !== fingerprint) {
        requestRef.current = {
          fingerprint,
          key: `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        };
      }
      const item = await dispatch(
        createReturn({payload, key: requestRef.current.key}),
      ).unwrap();
      navigation.replace('ReturnDetails', {returnId: item.id});
    } catch {
      /* Redux error is shown below. */
    }
  };
  return (
    <Page>
      <Title>Start a return</Title>
      <Copy>
        Review extracted details before any retailer action. Email content is
        sent to OpenAI only when AI parsing is enabled; live browser automation
        also uses OpenAI for the order and retailer page.
      </Copy>
      {(localError || error) && <Notice message={localError || error || ''} />}
      {!details ? (
        <>
          <Field
            label="Order confirmation email"
            value={email}
            onChangeText={setEmail}
            multiline
          />
          <Button title="Upload email file" onPress={upload} secondary />
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
            <Switch
              accessibilityLabel="Use OpenAI parsing"
              value={useAI}
              onValueChange={setUseAI}
            />
            <Text>Use OpenAI parsing</Text>
          </View>
          {parsing ? (
            <Loading label="Extracting order details…" />
          ) : (
            <Button
              title="Extract order details"
              onPress={parse}
              disabled={!email.trim()}
            />
          )}
          <Button
            title="Enter order manually"
            onPress={() =>
              setDetails({
                orderId: '',
                retailer: '',
                customerEmail: '',
                productName: '',
              })
            }
            secondary
          />
        </>
      ) : (
        <Card>
          <Copy>Review your order</Copy>
          <Field
            label="Order number"
            value={details.orderId}
            onChangeText={(value) => patch('orderId', value)}
          />
          <Field
            label="Customer email"
            value={details.customerEmail || ''}
            onChangeText={(value) => patch('customerEmail', value)}
          />
          <Field
            label="Product to return"
            value={details.productName || ''}
            onChangeText={(value) => patch('productName', value)}
          />
          <Copy>Retailer: {details.retailer || 'Choose below'}</Copy>
          {retailers.map((r) => (
            <Button
              key={r.name}
              title={`${r.name === details.retailer ? '✓ ' : ''}${r.name}`}
              secondary
              onPress={() => patch('retailer', r.name)}
            />
          ))}
          <Field
            label="Return instruction"
            value={instruction}
            onChangeText={setInstruction}
          />
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
            <Switch
              accessibilityLabel="Demo mode"
              disabled={!!existing}
              value={demo}
              onValueChange={setDemo}
            />
            <Text>Demo mode (no real return)</Text>
          </View>
          <Button
            title={
              busy
                ? 'Saving…'
                : existing
                  ? 'Save updated details'
                  : 'Save for confirmation'
            }
            onPress={save}
            disabled={
              busy ||
              !details.orderId.trim() ||
              !retailers.some((r) => r.name === details.retailer)
            }
          />
          <Button
            title="Back to email"
            onPress={() => setDetails(null)}
            secondary
          />
        </Card>
      )}
    </Page>
  );
}
