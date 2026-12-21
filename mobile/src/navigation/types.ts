import { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  SignIn: { prefillEmail?: string } | undefined;
  SignUp: undefined;
};

export type MarketsStackParamList = {
  MarketsHome: undefined;
  StockDetail: { ticker: string; riskRequest?: number };
};

export type PortfolioStackParamList = {
  PortfolioHome: undefined;
  HoldingDetail: { holdingId: string };
  AddHolding: { holdingId?: string } | undefined;
};

export type RootTabParamList = {
  HomeTab: undefined;
  MarketsTab: NavigatorScreenParams<MarketsStackParamList>;
  PortfolioTab: NavigatorScreenParams<PortfolioStackParamList>;
  InsightsTab: undefined;
  AdminTab: undefined;
  ProfileTab: undefined;
};
