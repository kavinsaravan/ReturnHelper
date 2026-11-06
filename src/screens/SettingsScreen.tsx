import React, {useState} from 'react';
import {Page, Title, Copy, Field, Button, Notice, Card} from '../components/UI';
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
      <Title>Settings</Title>
      <Copy>
        Connect this app to your personal ReturnsRunner backend. Provider and
        OpenAI keys stay on the server.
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
        onPress={() => {
          try {
            if (url && !/^https?:\/\//.test(url)) {
              throw new Error('Use an HTTP or HTTPS API URL.');
            }
            dispatch(settingsChanged({baseUrl: url.replace(/\/$/, ''), token}));
            dispatch(refreshReturns());
            setMessage(
              'Connection saved. The access token stays in memory and must be re-entered after restarting.',
            );
          } catch (e) {
            setMessage(String(e));
          }
        }}
      />
      <Button
        title="Check integrations"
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
      {!!message && <Notice message={message} />}
      <Card>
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
