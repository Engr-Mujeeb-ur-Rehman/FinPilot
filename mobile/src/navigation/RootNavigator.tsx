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

export function RootNavigator() {
  const { colors, navigationTheme } = useTheme();
  const { status, isAdmin } = useAuth();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 6);

  if (status === 'restoring') {
    return (
      <View style={[styles.splash, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="small" color={colors.accent} />
      </View>
    );
  }

  return (
    <NavigationContainer theme={navigationTheme}>
      {status === 'signedOut' ? (
        <AuthNavigator />
      ) : (
        <Tab.Navigator
          initialRouteName="HomeTab"
          screenOptions={({ route }) => ({
            headerShown: false,
            tabBarActiveTintColor: colors.accent,
            tabBarInactiveTintColor: colors.textMuted,
            tabBarStyle: {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              borderTopWidth: 1,
              height: 58 + bottomInset,
              paddingTop: 6,
              paddingBottom: bottomInset,
              elevation: 0,
              shadowOpacity: 0,
            },
            tabBarItemStyle: {
              minHeight: MIN_TOUCH_TARGET,
              justifyContent: 'center',
            },
            tabBarLabelStyle: {
              fontFamily: FONT_FAMILIES.semiBold,
              fontSize: 11,
              fontWeight: '600',
              marginTop: 2,
            },
            tabBarIcon: ({ color, size }) => {
              const iconName: React.ComponentProps<typeof Feather>['name'] =
                route.name === 'HomeTab'
                  ? 'home'
                  : route.name === 'MarketsTab'
                    ? 'trending-up'
                    : route.name === 'PortfolioTab'
                      ? 'pie-chart'
                      : route.name === 'InsightsTab'
                        ? 'bar-chart-2'
                        : route.name === 'AdminTab'
                          ? 'shield'
                          : 'user';
              return <Feather name={iconName} size={Math.min(size, 20)} color={color} />;
            },
          })}
        >
          <Tab.Screen
            name="HomeTab"
            component={HomeScreen}
            options={{ title: 'Home', tabBarAccessibilityLabel: 'Home tab' }}
          />
          <Tab.Screen
            name="MarketsTab"
            component={MarketsStackNavigator}
            options={{ title: 'Markets', tabBarAccessibilityLabel: 'Markets tab' }}
          />
          <Tab.Screen
            name="PortfolioTab"
            component={PortfolioStackNavigator}
            options={{ title: 'Portfolio', tabBarAccessibilityLabel: 'Portfolio tab' }}
          />
          <Tab.Screen
            name="InsightsTab"
            component={InsightsScreen}
            options={{ title: 'Insights', tabBarAccessibilityLabel: 'Insights tab' }}
          />
          {isAdmin ? (
            <Tab.Screen
              name="AdminTab"
              component={AdminScreen}
              options={{ title: 'Admin', tabBarAccessibilityLabel: 'Admin panel tab' }}
            />
          ) : null}
          <Tab.Screen
            name="ProfileTab"
            component={ProfileScreen}
            options={{ title: 'Account', tabBarAccessibilityLabel: 'Account and settings tab' }}
          />
        </Tab.Navigator>
      )}
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
