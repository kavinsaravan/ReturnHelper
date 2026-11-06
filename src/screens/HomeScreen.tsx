import React from 'react';
import {useNavigation} from '@react-navigation/native';
import type {StackNavigationProp} from '@react-navigation/stack';
import type {RootStackParamList} from '../../App';
import {Page, Title, Copy, Card, Button} from '../components/UI';
import {useAppSelector} from '../store/hooks';
export default function HomeScreen() {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const items = useAppSelector((s) => s.returns.items);
  return (
    <Page>
      <Title>ReturnsRunner</Title>
      <Copy>Manage your returns from order email to shipping label.</Copy>
      <Card>
        <Copy>1. Paste or upload your confirmation email.</Copy>
        <Copy>2. Review the extracted order and confirm your return.</Copy>
        <Copy>
          3. Follow live progress, download your label, and book pickup.
        </Copy>
      </Card>
      <Button
        title="Start a return"
        onPress={() => navigation.navigate('EmailInput')}
      />
      <Button
        title={`My returns (${items.length})`}
        onPress={() => navigation.navigate('ReturnsDashboard')}
        secondary
      />
      <Card>
        <Copy>
          Supports Amazon, Target, and Walmart only. Live automation depends on
          each retailer’s access and return policy. Login, CAPTCHA, and missing
          integrations appear as steps needing your attention.
        </Copy>
        <Copy>
          Demo returns are clearly marked and never create real returns or
          shipping bookings.
        </Copy>
      </Card>
    </Page>
  );
}
