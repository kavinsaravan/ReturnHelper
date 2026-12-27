import React, {useState} from 'react';
import {
  Page,
  Title,
  Copy,
  Field,
  Button,
  Notice,
  Card,
  Eyebrow,
  SectionTitle,
} from '../components/UI';
import {settingsChanged, refreshReturns} from '../store';
import {useAppDispatch, useAppSelector} from '../store/hooks';
import {api} from '../api/client';
export default function SettingsScreen() {
  const dispatch = useAppDispatch();
  const settings = useAppSelector((s) => s.returns.settings);
  const [url, setUrl] = useState(settings.baseUrl);
  const [token, setToken] = useState(settings.token);
  const [message, setMessage] = useState('');
  return (
    <Page>
      <Eyebrow>MAKE YOURSELF AT HOME</Eyebrow>
      <Title>Settings</Title>
      <Copy>Your connection, your workspace.</Copy>
      <Card>
        <SectionTitle>Connection</SectionTitle>
        <Copy>
          Connect to your personal ReturnsRunner API. Provider and OpenAI keys
          stay on the server.
        </Copy>
        <Field
          label="API URL (empty for web development proxy)"
          value={url}
          onChangeText={setUrl}
        />
        <Field
          label="API access token"
          value={token}
          onChangeText={setToken}
          secureTextEntry
        />
        <Button
          title="Save connection"
          icon="check"
          onPress={() => {
            try {
              if (url && !/^https?:\/\//.test(url)) {
                throw new Error('Use an HTTP or HTTPS API URL.');
              }
              dispatch(
                settingsChanged({baseUrl: url.replace(/\/$/, ''), token}),
              );
              dispatch(refreshReturns());
              setMessage(
                'Connection saved. The access token stays in memory and must be re-entered after restarting.',
              );
            } catch (e) {
              setMessage(String(e));
            }
          }}
        />
      </Card>
      <Card>
        <SectionTitle>Connected services</SectionTitle>
        <Copy>See which services are ready for your returns.</Copy>
        <Button
          title="Check integrations"
          icon="link"
          secondary
          onPress={async () => {
            try {
              const c = await api.capabilities();
              setMessage(
                `OpenAI: ${c.ai ? 'configured' : 'not configured'} · Shipping: ${c.shipping ? 'configured' : 'not configured'} · Incoming email: ${c.inbound ? 'configured' : 'not configured'} · Demo: ${c.demo ? 'enabled' : 'disabled'}`,
              );
            } catch (e) {
              setMessage(String(e));
            }
          }}
        />
      </Card>
      {!!message && <Notice message={message} tone="info" />}
      <Card>
        <SectionTitle>Good to know</SectionTitle>
        <Copy>
          Use your computer’s LAN address for a physical phone; Android emulator
          defaults to 10.0.2.2. Use HTTPS outside local development.
        </Copy>
        <Copy>
          History and progress are cached on this device with AsyncStorage.
          Email bodies are not cached. This is a personal backend; do not share
          its API token.
        </Copy>
      </Card>
    </Page>
  );
}
