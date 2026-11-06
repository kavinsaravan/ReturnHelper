import 'react-native-gesture-handler';
import React, {useEffect, useState} from 'react';
import {AppState, Text} from 'react-native';
import {Provider} from 'react-redux';
import {NavigationContainer} from '@react-navigation/native';
import {createStackNavigator} from '@react-navigation/stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import HomeScreen from './src/screens/HomeScreen';
import EmailInputScreen from './src/screens/EmailInputScreen';
import ReturnsDashboardScreen from './src/screens/ReturnsDashboardScreen';
import ReturnDetailsScreen from './src/screens/ReturnDetailsScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import {store, hydrate, refreshReturns, connectPersistence} from './src/store';
import {useAppSelector, useAppDispatch} from './src/store/hooks';
import {Notice, Loading, Page} from './src/components/UI';
export type RootStackParamList = {
  Main: undefined;
  Home: undefined;
  EmailInput: {returnId?: string} | undefined;
  ReturnsDashboard: undefined;
  ReturnDetails: {returnId: string};
  Settings: undefined;
};
const Stack = createStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator();
const tabIcons: Record<string, (props: {color: string}) => React.JSX.Element> =
  {
    Home: ({color}) => <Text style={{color, fontSize: 22}}>⌂</Text>,
    ReturnsDashboard: ({color}) => <Text style={{color, fontSize: 22}}>↩</Text>,
    Settings: ({color}) => <Text style={{color, fontSize: 22}}>⚙</Text>,
  };
function MainTabs() {
  return (
    <Tabs.Navigator
      screenOptions={({route}) => ({
        tabBarIcon: tabIcons[route.name],
        headerShown: false,
        tabBarActiveTintColor: '#4338ca',
        tabBarShowLabel: true,
      })}
    >
      <Tabs.Screen name="Home" component={HomeScreen} />
      <Tabs.Screen
        name="ReturnsDashboard"
        component={ReturnsDashboardScreen}
        options={{title: 'My returns'}}
      />
      <Tabs.Screen name="Settings" component={SettingsScreen} />
    </Tabs.Navigator>
  );
}
function Application() {
  const dispatch = useAppDispatch();
  const {hydrated, storageError, items} = useAppSelector((s) => s.returns);
  const [persistence] = useState(() => connectPersistence(store));
  useEffect(() => {
    dispatch(hydrate());
    return () => persistence.unsubscribe();
  }, [dispatch, persistence]);
  const active = items.some((r) => r.status === 'processing');
  useEffect(() => {
    if (!hydrated) {
      return;
    }
    let foreground =
      AppState.currentState === 'active' || AppState.currentState == null;
    dispatch(refreshReturns());
    const subscription = AppState.addEventListener('change', (state) => {
      foreground = state === 'active';
      if (foreground) {
        dispatch(refreshReturns());
      }
    });
    const interval = setInterval(
      () => {
        if (foreground) {
          dispatch(refreshReturns());
        }
      },
      active ? 3000 : 15000,
    );
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [dispatch, hydrated, active]);
  if (!hydrated) {
    return (
      <Page>
        <Loading label="Restoring saved returns…" />
      </Page>
    );
  }
  return (
    <>
      {storageError && (
        <Notice message={storageError} onRetry={() => persistence.retry()} />
      )}
      <NavigationContainer>
        <Stack.Navigator
          screenOptions={{
            headerStyle: {backgroundColor: '#4338ca'},
            headerTintColor: '#fff',
          }}
        >
          <Stack.Screen
            name="Main"
            component={MainTabs}
            options={{title: 'ReturnsRunner'}}
          />
          <Stack.Screen
            name="EmailInput"
            component={EmailInputScreen}
            options={{title: 'Start a return'}}
          />
          <Stack.Screen
            name="ReturnDetails"
            component={ReturnDetailsScreen}
            options={{title: 'Return details'}}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
}
export default function App() {
  return (
    <Provider store={store}>
      <SafeAreaProvider>
        <Application />
      </SafeAreaProvider>
    </Provider>
  );
}
