import { HoldingDetailScreen } from '../screens/HoldingDetailScreen';
import { Feather } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../context/AuthContext';
import { AddHoldingScreen } from '../screens/AddHoldingScreen';
import { AdminScreen } from '../screens/AdminScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { InsightsScreen } from '../screens/InsightsScreen';
import { MarketsScreen } from '../screens/MarketsScreen';
import { PortfolioScreen } from '../screens/PortfolioScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { SignInScreen } from '../screens/SignInScreen';
import { SignUpScreen } from '../screens/SignUpScreen';
import { StockDetailScreen } from '../screens/StockDetailScreen';
import { useTheme } from '../theme/ThemeContext';
import { FONT_FAMILIES, MIN_TOUCH_TARGET } from '../theme/tokens';
import {
  AuthStackParamList,
  MarketsStackParamList,
  PortfolioStackParamList,
  RootTabParamList,
} from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const AppStack = createNativeStackNavigator<{ Main: undefined; PortfolioTab: import('@react-navigation/native').NavigatorScreenParams<PortfolioStackParamList>; ProfileTab: undefined; AdminTab: undefined }>();
const Tab = createBottomTabNavigator<RootTabParamList>();
const MarketsStack = createNativeStackNavigator<MarketsStackParamList>();
const PortfolioStack = createNativeStackNavigator<PortfolioStackParamList>();

function AuthNavigator() {
  const { colors } = useTheme();
  return (
    <AuthStack.Navigator
      initialRouteName="SignIn"
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <AuthStack.Screen name="SignIn" component={SignInScreen} />
      <AuthStack.Screen name="SignUp" component={SignUpScreen} />
    </AuthStack.Navigator>
  );
}

function MarketsStackNavigator() {
  const { colors } = useTheme();
  return (
    <MarketsStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: {
          fontFamily: FONT_FAMILIES.semiBold,
          fontSize: 16,
          fontWeight: '600',
        },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <MarketsStack.Screen
        name="MarketsHome"
        component={MarketsScreen}
        options={{ headerShown: false }}
      />
      <MarketsStack.Screen
        name="StockDetail"
        component={StockDetailScreen}
        options={({ route }) => ({
          title: route.params.ticker.toUpperCase(),
          headerBackTitle: 'Markets',
        })}
      />
    </MarketsStack.Navigator>
  );
}

function PortfolioStackNavigator() {
  const { colors } = useTheme();
  return (
    <PortfolioStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: {
          fontFamily: FONT_FAMILIES.semiBold,
          fontSize: 16,
          fontWeight: '600',
        },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <PortfolioStack.Screen
        name="PortfolioHome"
        component={PortfolioScreen}
        options={{ headerShown: false }}
      />
      <PortfolioStack.Screen name="HoldingDetail" component={HoldingDetailScreen} options={{title: 'Holding details'}} />
      <PortfolioStack.Screen
        name="AddHolding"
        component={AddHoldingScreen}
        options={({ route }) => ({
          title: route.params?.holdingId ? 'Edit Holding' : 'Add Holding',
          headerBackTitle: 'Portfolio',
        })}
      />
    </PortfolioStack.Navigator>
  );
}

function MainTabs() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return <Tab.Navigator screenOptions={{
    headerShown: false, tabBarActiveTintColor: colors.onAccent,
    tabBarInactiveTintColor: colors.textSecondary, tabBarActiveBackgroundColor: colors.accent,
    tabBarStyle: { backgroundColor: colors.surface, borderTopWidth: 0, height: 68 + insets.bottom, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 10), elevation: 0 },
    tabBarItemStyle: { borderRadius: 24, marginHorizontal: 4, minHeight: 44 },
    tabBarLabelStyle: { fontFamily: FONT_FAMILIES.semiBold, fontSize: 12 },
    tabBarIconStyle: { display: 'none' }, tabBarLabelPosition: 'beside-icon',
  }}>
    <Tab.Screen name="HomeTab" component={HomeScreen} options={{title: 'Overview'}} />
    <Tab.Screen name="MarketsTab" component={MarketsStackNavigator} options={{title: 'Markets'}} />
    <Tab.Screen name="InsightsTab" component={InsightsScreen} options={{title: 'Insights'}} />
  </Tab.Navigator>;
}
export function RootNavigator() {
  const { colors, navigationTheme } = useTheme();
  const { status, isAdmin } = useAuth();
  if (status === 'restoring') return <View style={[styles.splash, {backgroundColor: colors.background}]}><ActivityIndicator color={colors.accent} /></View>;
  return <NavigationContainer theme={navigationTheme}>
    {status === 'signedOut' ? <AuthNavigator /> :
      <AppStack.Navigator initialRouteName={isAdmin ? 'AdminTab' : 'Main'} screenOptions={{headerShadowVisible: false, headerStyle: {backgroundColor: colors.background}, headerTintColor: colors.textPrimary, headerTitleStyle: {fontFamily: FONT_FAMILIES.bold}, contentStyle: {backgroundColor: colors.background}}}>
        <AppStack.Screen name="Main" component={MainTabs} options={{headerShown:false}} />
        <AppStack.Screen name="PortfolioTab" component={PortfolioStackNavigator} options={{title: 'Portfolio'}} />
        <AppStack.Screen name="ProfileTab" component={ProfileScreen} options={{title: 'My account'}} />
        {isAdmin && <AppStack.Screen name="AdminTab" component={AdminScreen} options={{title: 'Administration'}} />}
      </AppStack.Navigator>}
  </NavigationContainer>;
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
