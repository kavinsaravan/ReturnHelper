import React, {useRef, useState} from 'react';
import {Switch, Text, View, TouchableOpacity, StyleSheet} from 'react-native';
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
  Eyebrow,
  SectionTitle,
  Icon,
  colors,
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
      <View style={styles.intro}>
        <Eyebrow>LET’S MAKE ROOM FOR WHAT’S NEXT</Eyebrow>
        <Title>Start a return</Title>
        <Copy>Add your order. We’ll help you take it from there.</Copy>
      </View>
      <View style={styles.steps}>
        <Text style={[styles.step, !details && styles.currentStep]}>
          1 Add order
        </Text>
        <Icon name="chevron-right" size={14} color={colors.muted} />
        <Text style={[styles.step, !!details && styles.currentStep]}>
          2 Review details
        </Text>
      </View>
      {(localError || error) && <Notice message={localError || error || ''} />}
      {!details ? (
        <>
          <Card>
            <SectionTitle>Your order email</SectionTitle>
            <Copy>Paste the confirmation email from your retailer.</Copy>
            <Field
              label="Order confirmation email"
              value={email}
              onChangeText={setEmail}
              multiline
              placeholder="Paste your order confirmation here…"
            />
            <Button
              title="Upload email file"
              onPress={upload}
              secondary
              icon="upload-cloud"
            />
            <View style={styles.toggle}>
              <View style={styles.toggleCopy}>
                <Text style={styles.toggleTitle}>Use OpenAI parsing</Text>
                <Text style={styles.toggleDescription}>
                  Optional. Sends the email to OpenAI for extraction.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Use OpenAI parsing"
                value={useAI}
                onValueChange={setUseAI}
                trackColor={{false: '#D7DFD3', true: colors.primary}}
                thumbColor="#FFFFFF"
              />
            </View>
            {parsing ? (
              <Loading label="Extracting order details…" />
            ) : (
              <Button
                title="Extract order details"
                onPress={parse}
                disabled={!email.trim()}
                icon="arrow-right"
              />
            )}
          </Card>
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
            icon="edit-3"
          />
        </>
      ) : (
        <Card>
          <SectionTitle>Review your order</SectionTitle>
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
          <View style={styles.retailers}>
            {retailers.map((r) => (
              <TouchableOpacity
                key={r.name}
                accessibilityRole="button"
                accessibilityState={{selected: r.name === details.retailer}}
                onPress={() => patch('retailer', r.name)}
                style={[
                  styles.retailer,
                  r.name === details.retailer && styles.selectedRetailer,
                ]}
              >
                <Text
                  style={[
                    styles.retailerText,
                    r.name === details.retailer && styles.selectedRetailerText,
                  ]}
                >
                  {r.name}
                </Text>
                {r.name === details.retailer && <Icon name="check" size={13} />}
              </TouchableOpacity>
            ))}
          </View>
          <Field
            label="Return instruction"
            value={instruction}
            onChangeText={setInstruction}
          />
          <View style={styles.toggle}>
            <View style={styles.toggleCopy}>
              <Text style={styles.toggleTitle}>Demo mode (no real return)</Text>
              <Text style={styles.toggleDescription}>
                Try the flow with a sample shipping label.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Demo mode"
              disabled={!!existing}
              value={demo}
              onValueChange={setDemo}
              trackColor={{false: '#D7DFD3', true: colors.primary}}
              thumbColor="#FFFFFF"
            />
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
            icon="arrow-right"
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
      <Notice
        tone="info"
        message="You review and confirm before a return starts. Live browser automation uses OpenAI for order details and retailer pages."
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  intro: {gap: 7},
  steps: {flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap'},
  step: {
    fontSize: 11,
    lineHeight: 17,
    color: colors.muted,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  currentStep: {
    backgroundColor: colors.soft,
    color: colors.primary,
    fontWeight: '700',
    borderRadius: 10,
    overflow: 'hidden',
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F4F7F0',
    borderRadius: 13,
    padding: 13,
  },
  toggleCopy: {flex: 1, gap: 4},
  toggleTitle: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.text,
    fontWeight: '600',
  },
  toggleDescription: {fontSize: 11, lineHeight: 16, color: colors.muted},
  retailers: {flexDirection: 'row', gap: 8, flexWrap: 'wrap'},
  retailer: {
    flexGrow: 1,
    minWidth: 78,
    minHeight: 44,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
  },
  selectedRetailer: {backgroundColor: colors.soft, borderColor: colors.primary},
  retailerText: {fontSize: 11, fontWeight: '500', color: colors.muted},
  selectedRetailerText: {color: colors.primary, fontWeight: '700'},
});
