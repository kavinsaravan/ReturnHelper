import 'react-native-gesture-handler';
import React, {useEffect, useState} from 'react';
import {AppState, Text, View, StatusBar, StyleSheet} from 'react-native';
import {Provider} from 'react-redux';
import {NavigationContainer, DefaultTheme} from '@react-navigation/native';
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
import {
  Notice,
  Loading,
  Page,
  Icon,
  colors,
  type IconName,
} from './src/components/UI';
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
function TabIcon({
  name,
  color,
  focused,
}: {
  name: IconName;
  color: string;
  focused: boolean;
}) {
  return (
    <View
      style={[navigationStyles.tabIcon, focused && navigationStyles.activeTab]}
    >
      <Icon name={name} size={19} color={color} />
    </View>
  );
}
type TabIconProps = {color: string; focused: boolean};
const tabIcons = {
  Home: (props: TabIconProps) => <TabIcon name="home" {...props} />,
  ReturnsDashboard: (props: TabIconProps) => (
    <TabIcon name="archive" {...props} />
  ),
  Settings: (props: TabIconProps) => <TabIcon name="sliders" {...props} />,
};
function Brand() {
  return (
    <View style={navigationStyles.brand}>
      <View style={navigationStyles.brandMark}>
        <Icon name="corner-up-left" size={17} color="#FFFFFF" />
      </View>
      <Text style={navigationStyles.brandText}>ReturnsRunner</Text>
    </View>
  );
}
const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.bg,
    card: colors.bg,
    text: colors.text,
    border: colors.border,
  },
};
function MainTabs() {
  return (
    <Tabs.Navigator
      screenOptions={({route}) => ({
        tabBarIcon: tabIcons[route.name as keyof typeof tabIcons],
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: '#7C897F',
        tabBarStyle: navigationStyles.tabBar,
        tabBarLabelStyle: navigationStyles.tabLabel,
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
      <NavigationContainer theme={navigationTheme}>
        <Stack.Navigator
          screenOptions={{
            headerStyle: {
              backgroundColor: colors.bg,
              shadowOpacity: 0,
              elevation: 0,
              borderBottomWidth: 0,
            },
            headerTintColor: colors.text,
            headerTitleStyle: {fontSize: 16, fontWeight: '600'},
            headerBackTitleVisible: false,
          }}
        >
          <Stack.Screen
            name="Main"
            component={MainTabs}
            options={{title: 'ReturnsRunner', headerTitle: Brand}}
          />
          <Stack.Screen
            name="EmailInput"
            component={EmailInputScreen}
            options={{title: 'New return'}}
          />
          <Stack.Screen
            name="ReturnDetails"
            component={ReturnDetailsScreen}
            options={{title: 'Return overview'}}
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
        <StatusBar barStyle="dark-content" backgroundColor={colors.bg} />
        <Application />
      </SafeAreaProvider>
    </Provider>
  );
}

const navigationStyles = StyleSheet.create({
  brand: {flexDirection: 'row', alignItems: 'center', gap: 9},
  brandMark: {
    height: 28,
    width: 28,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.3,
  },
  tabBar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    height: 68,
    paddingTop: 6,
    paddingBottom: 7,
    elevation: 0,
  },
  tabIcon: {
    width: 48,
    height: 30,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeTab: {backgroundColor: colors.soft},
  tabLabel: {fontSize: 10, fontWeight: '600'},
});
