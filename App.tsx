import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { Component, ReactNode, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import LoginScreen from './src/screens/LoginScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import InventoryScreen from './src/screens/InventoryScreen';
import AddProductScreen from './src/screens/AddProductScreen';
import MovementsScreen from './src/screens/MovementsScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import { ThemeProvider, useAppTheme } from './src/theme/ThemeContext';
import { InventoryProvider } from './src/data/InventoryContext';
import { supabase } from './src/lib/supabase';
import { AuthProvider, useAuthProfile } from './src/data/AuthContext';
import {
  disablePushNotificationsForCurrentUser,
  registerPushNotifications,
} from './src/lib/pushNotifications';

export type RootStackParamList = {
  Login: undefined;
  Main: undefined;
  AddProduct: undefined;
};

export type MainTabParamList = {
  Dashboard: undefined;
  Inventory: { productId?: string } | undefined;
  Movements: undefined;
  Profile: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: '100vh', padding: 32, boxSizing: 'border-box', background: '#0F172A', color: '#F8FAFC', fontFamily: 'Segoe UI, sans-serif' }}>
          <h1>StockFlow no pudo iniciar</h1>
          <p>Reinicia la aplicacion. Si el problema continua, comparte esta pantalla con soporte.</p>
        </div>
      );
    }
    return this.props.children;
  }
}

function MainTabs({ onLogout, requirePasswordChange }: { onLogout: () => void; requirePasswordChange: boolean }) {
  const { colors } = useAppTheme();
  const { isAdmin } = useAuthProfile();

  return (
    <Tab.Navigator
      initialRouteName={requirePasswordChange ? 'Profile' : 'Dashboard'}
      screenOptions={({ route }) => ({
        tabBarPosition: 'left',
        tabBarVariant: 'material',
        tabBarLabelPosition: 'beside-icon',
        headerShown: false,
        tabBarActiveTintColor: '#2563EB',
        tabBarInactiveTintColor: colors.mutedText,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          width: 232,
          paddingTop: 18,
          backgroundColor: colors.tabBar,
          borderRightColor: colors.border,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        tabBarIcon: ({ color, size, focused }) => {
          const icons: Record<keyof MainTabParamList, keyof typeof Ionicons.glyphMap> = {
            Dashboard: focused ? 'grid' : 'grid-outline',
            Inventory: focused ? 'cube' : 'cube-outline',
            Movements: focused ? 'swap-horizontal' : 'swap-horizontal-outline',
            Profile: focused ? 'person' : 'person-outline',
          };
          return <Ionicons name={icons[route.name]} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{ tabBarLabel: 'Inicio' }}
      />
      <Tab.Screen
        name="Inventory"
        component={InventoryScreen}
        options={{ tabBarLabel: 'Inventario' }}
      />
      <Tab.Screen
        name="Movements"
        component={MovementsScreen}
        options={{ tabBarLabel: 'Movimientos' }}
      />
      <Tab.Screen name="Profile" options={{ tabBarLabel: 'Perfil' }}>
        {() => <ProfileScreen onLogout={onLogout} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

export default function App() {
  const [isSignedIn, setIsSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    const sessionTimeout = setTimeout(() => setIsSignedIn(false), 8000);
    supabase.auth.getSession()
      .then(({ data }) => {
        setIsSignedIn(Boolean(data.session));
        if (data.session) window.stockflowDesktop?.notifyLoginSuccess();
      })
      .catch(() => setIsSignedIn(false));

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') {
        setIsSignedIn(true);
        window.stockflowDesktop?.notifyLoginSuccess();
      } else if (event === 'SIGNED_OUT') {
        setIsSignedIn(false);
      }
    });

    return () => {
      clearTimeout(sessionTimeout);
      data.subscription.unsubscribe();
    };
  }, []);

  if (isSignedIn === null) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0F172A', color: '#F8FAFC', fontFamily: 'Segoe UI, sans-serif' }}>
        Cargando StockFlow...
      </div>
    );
  }

  return (
    <AppErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <InventoryProvider>
            <AppNavigation isSignedIn={isSignedIn} setIsSignedIn={setIsSignedIn} />
          </InventoryProvider>
        </AuthProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}

function AppNavigation({
  isSignedIn,
  setIsSignedIn,
}: {
  isSignedIn: boolean;
  setIsSignedIn: (value: boolean) => void;
}) {
  const { isDark } = useAppTheme();
  const { profile, loading } = useAuthProfile();

  useEffect(() => {
    if (!isSignedIn || !profile?.id || !profile.activo) return;

    let cancelled = false;
    const registerDevice = async () => {
      const preferenceKey = `notifications_enabled:${profile.id}`;
      let preference = await AsyncStorage.getItem(preferenceKey);
      if (preference === null) {
        preference = await AsyncStorage.getItem('notifications_enabled');
      }
      if (cancelled) return;

      if (preference === 'false') {
        await disablePushNotificationsForCurrentUser().catch(() => undefined);
        return;
      }

      await registerPushNotifications().catch(() => undefined);
    };

    void registerDevice();
    return () => {
      cancelled = true;
    };
  }, [isSignedIn, profile?.id, profile?.activo]);

  if (isSignedIn && loading) return null;

  return (
    <>
      <NavigationContainer>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {!isSignedIn ? (
            <Stack.Screen name="Login">
              {() => <LoginScreen onLogin={() => setIsSignedIn(true)} />}
            </Stack.Screen>
          ) : (
            <>
              <Stack.Screen name="Main">
                {() => (
                  <MainTabs
                    onLogout={() => setIsSignedIn(false)}
                    requirePasswordChange={Boolean(profile?.debe_cambiar_password)}
                  />
                )}
              </Stack.Screen>
              <Stack.Screen
                name="AddProduct"
                component={AddProductScreen}
                options={{
                  presentation: 'modal',
                  headerShown: false,
                  animation: 'slide_from_bottom',
                }}
              />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
      <UpdateNotice />
    </>
  );
}

function UpdateNotice() {
  const [status, setStatus] = useState<{ status: string; message: string; percent?: number } | null>(null);

  useEffect(() => {
    const desktop = window.stockflowDesktop;
    if (!desktop) return;
    const unsubscribe = desktop.onUpdateStatus(setStatus);
    void desktop.getUpdateStatus().then(setStatus).catch(() => undefined);
    return unsubscribe;
  }, []);

  if (!status || status.status === 'none' || status.status === 'checking') return null;

  return (
    <div role="status" aria-live="polite" style={{ position: 'fixed', right: 20, bottom: 20, zIndex: 9999, width: 360, maxWidth: 'calc(100vw - 40px)', boxSizing: 'border-box', padding: 16, borderRadius: 14, background: '#1E293B', color: '#F8FAFC', boxShadow: '0 8px 24px rgba(0,0,0,.35)', fontFamily: 'Segoe UI, sans-serif' }}>
      <div style={{ fontWeight: 700, marginBottom: 8 }}>Actualización de StockFlow</div>
      <div style={{ fontSize: 14, lineHeight: 1.45 }}>{status.message}</div>
      {status.status === 'available' && (
        <button onClick={() => window.stockflowDesktop?.downloadUpdate()} style={{ border: 0, borderRadius: 8, padding: '9px 14px', marginTop: 12, background: '#2563EB', color: 'white', fontWeight: 700, cursor: 'pointer' }}>
          Descargar actualización
        </button>
      )}
      {status.status === 'downloading' && (
        <div style={{ marginTop: 12 }}>
          <div style={{ height: 7, borderRadius: 8, overflow: 'hidden', background: '#334155' }}>
            <div style={{ width: String(Math.max(0, Math.min(100, status.percent ?? 0))) + '%', height: '100%', background: '#3B82F6', transition: 'width .25s ease' }} />
          </div>
          <div style={{ marginTop: 6, fontSize: 12, color: '#CBD5E1' }}>{status.percent ?? 0}%</div>
        </div>
      )}
      {status.status === 'error' && (
        <button onClick={() => window.stockflowDesktop?.checkForUpdates()} style={{ border: 0, borderRadius: 8, padding: '9px 14px', marginTop: 12, background: '#2563EB', color: 'white', fontWeight: 700, cursor: 'pointer' }}>
          Reintentar
        </button>
      )}
    </div>
  );
}
