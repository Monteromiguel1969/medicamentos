import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PaperProvider } from 'react-native-paper';
import { StatusBar } from 'expo-status-bar';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { initDatabase, syncAllScheduledNotifications } from './src/database/database';
import {
  ensureCriticalChannel,
  requestNotificationPermissions,
} from './src/notifications/notifications';
import { chemistDarkTheme } from './src/theme';
import ConsultaScreen from './src/screens/ConsultaScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import GestionScreen from './src/screens/GestionScreen';

const Tab = createBottomTabNavigator();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: '#0b0f14',
    card: '#151b24',
    border: '#26303e',
    primary: '#00e676',
    text: '#e8eef5',
  },
};

export default function App() {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState(null);
  const [bootKey, setBootKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setInitError(null);
      try {
        await initDatabase();
        await ensureCriticalChannel();
        await requestNotificationPermissions();
        await syncAllScheduledNotifications();
        if (!cancelled) {
          setReady(true);
        }
      } catch (e) {
        console.error('Medicacion arranque:', e);
        if (!cancelled) {
          setInitError(e instanceof Error ? e.message : String(e));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bootKey]);

  if (!ready) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <PaperProvider theme={chemistDarkTheme}>
          <View
            style={{
              flex: 1,
              justifyContent: 'center',
              alignItems: 'center',
              backgroundColor: chemistDarkTheme.colors.background,
              paddingHorizontal: 24,
            }}
          >
            {initError ? (
              <>
                <Text
                  style={{
                    color: chemistDarkTheme.colors.error ?? '#ff8a80',
                    textAlign: 'center',
                    marginBottom: 16,
                  }}
                >
                  {initError}
                </Text>
                <Pressable
                  onPress={() => {
                    setInitError(null);
                    setReady(false);
                    setBootKey((k) => k + 1);
                  }}
                  style={({ pressed }) => ({
                    paddingVertical: 12,
                    paddingHorizontal: 20,
                    backgroundColor: pressed ? '#00c853' : chemistDarkTheme.colors.primary,
                    borderRadius: 8,
                  })}
                >
                  <Text style={{ color: '#0b0f14', fontWeight: '600' }}>Reintentar</Text>
                </Pressable>
              </>
            ) : (
              <ActivityIndicator size="large" color={chemistDarkTheme.colors.primary} />
            )}
          </View>
          <StatusBar style="light" />
        </PaperProvider>
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PaperProvider theme={chemistDarkTheme}>
          <NavigationContainer theme={navTheme}>
            <Tab.Navigator
              screenOptions={({ route }) => ({
                tabBarIcon: ({ color, size }) => {
                  const iconName =
                    route.name === 'Dashboard'
                      ? 'clock-alert'
                      : route.name === 'Gestion'
                        ? 'clipboard-list'
                        : 'table-large';
                  return <MaterialCommunityIcons name={iconName} size={size} color={color} />;
                },
                tabBarActiveTintColor: chemistDarkTheme.colors.primary,
                tabBarInactiveTintColor: '#6d7b8c',
                tabBarStyle: {
                  backgroundColor: '#151b24',
                  borderTopColor: '#26303e',
                },
                headerStyle: { backgroundColor: '#151b24' },
                headerTintColor: '#e8eef5',
              })}
            >
              <Tab.Screen
                name="Dashboard"
                component={DashboardScreen}
                options={{ title: 'Medicacion' }}
              />
              <Tab.Screen name="Gestion" component={GestionScreen} options={{ title: 'Gestión' }} />
              <Tab.Screen name="Consulta" component={ConsultaScreen} options={{ title: 'Consulta' }} />
            </Tab.Navigator>
          </NavigationContainer>
          <StatusBar style="light" />
        </PaperProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
