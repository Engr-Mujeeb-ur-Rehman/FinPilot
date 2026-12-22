import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import {
  INITIAL_DEMO_HOLDINGS,
  INITIAL_DEMO_PREDICTIONS,
  SAMPLE_AS_OF_SESSION,
  SAMPLE_BARS_MAP,
  generateSampleBars,
} from '../data/sampleData';
import {
  addRemoteHolding,
  analyzeRemotePortfolio,
  checkBackendHealth,
  createRemotePortfolio,
  deleteRemoteHolding,
  fetchModelsStatus,
  fetchPortfolios,
  fetchPredictionsHistory,
  fetchPreferences,
  getDefaultApiBaseUrl,
  normalizeBaseUrl,
  optimizeRemotePortfolio,
  postSavePrediction,
  resetRemoteDemoPortfolio,
  savePreferences,
  updateRemoteHolding,
} from '../services/api';
import {
  AuthUser,
  BackendModelsStatus,
  BackendStatus,
  HoldingItem,
  PortfolioOptimizationResult,
  PortfolioRiskMetrics,
  RiskTolerance,
  SavedPrediction,
  StockAnalysis,
  StockBar,
} from '../types/finpilot';
import { computePortfolioRisk, optimizePortfolioLongOnly } from '../utils/finance';

const API_URL_KEY = 'finpilot.apiBaseUrl.v1';

interface Workspace {
  key: string;
  baseUrl: string;
}

interface SavePredictionResult {
  created: boolean;
  record: SavedPrediction;
}

interface AppDataContextValue {
  hydrated: boolean;
  apiBaseUrl: string;
  backendStatus: BackendStatus;
  backendMode: string | null;
  lastCheckedAt: string | null;
  riskTolerance: RiskTolerance;
  activePortfolioId: number | null;
  holdings: HoldingItem[];
  predictions: SavedPrediction[];
  portfolioRisk: PortfolioRiskMetrics;
  modelsStatus: BackendModelsStatus | null;
  barsCache: Record<string, StockBar[]>;
  setApiBaseUrl: (nextUrl: string) => Promise<void>;
  testBackendConnection: (overrideUrl?: string) => Promise<boolean>;
  openUserWorkspace: (user: AuthUser, fresh?: boolean) => Promise<void>;
  syncAuthenticatedWorkspace: (overrideUrl?: string) => Promise<void>;
  clearUserWorkspace: () => void;
  setRiskTolerance: (next: RiskTolerance) => Promise<void>;
  addOrUpdateHolding: (input: {
    id?: string;
    ticker: string;
    quantity: number;
    average_cost: number;
    target_weight?: number;
  }) => Promise<void>;
  deleteHolding: (id: string) => Promise<void>;
  savePredictionSnapshot: (analysis: StockAnalysis) => Promise<SavePredictionResult>;
  runPortfolioOptimization: (maxSingleAssetWeight?: number) => Promise<PortfolioOptimizationResult>;
  cacheBars: (ticker: string, bars: StockBar[]) => void;
  resetDemoData: () => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | undefined>(undefined);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [apiBaseUrl, setApiBaseUrlState] = useState<string>(getDefaultApiBaseUrl());
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('checking');
  const [backendMode, setBackendMode] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [riskTolerance, setRiskToleranceState] = useState<RiskTolerance>('moderate');
  const [activePortfolioId, setActivePortfolioId] = useState<number | null>(null);
  const [holdings, setHoldings] = useState<HoldingItem[]>([]);
  const [predictions, setPredictions] = useState<SavedPrediction[]>([]);
  const [remoteRisk, setRemoteRisk] = useState<PortfolioRiskMetrics | null>(null);
  const [modelsStatus, setModelsStatus] = useState<BackendModelsStatus | null>(null);
  const [barsCache, setBarsCache] = useState<Record<string, StockBar[]>>(SAMPLE_BARS_MAP);
  const workspaceRef = useRef<Workspace | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const connectionCheck = useRef(0);
  const syncRequest = useRef(0);

  const clearUserWorkspace = useCallback(() => {
    workspaceRef.current = null;
    ++syncRequest.current;
    setWorkspace(null);
    setActivePortfolioId(null);
    setRemoteRisk(null);
    setHoldings([]);
    setPredictions([]);
    setRiskToleranceState('moderate');
    setBarsCache(SAMPLE_BARS_MAP);
  }, []);

  const openUserWorkspace = useCallback(async (user: AuthUser, fresh = false) => {
    clearUserWorkspace();
    // The old device-wide cache has no known owner. Never use it for a new session.
    const next = {
      key: `finpilot.workspace.v2:${apiBaseUrl}:${user.id}:${user.created_at}`,
      baseUrl: apiBaseUrl,
    };
    workspaceRef.current = next;
    if (!fresh) {
      try {
        const raw = await AsyncStorage.getItem(next.key);
        if (workspaceRef.current !== next) return;
        const cached = raw ? JSON.parse(raw) : null;
        if (Array.isArray(cached?.holdings)) setHoldings(cached.holdings);
        if (Array.isArray(cached?.predictions)) setPredictions(cached.predictions);
        if (['conservative', 'moderate', 'aggressive'].includes(cached?.riskTolerance)) {
          setRiskToleranceState(cached.riskTolerance);
        }
      } catch {
        // A missing or unreadable cache leaves this account empty until sync.
      }
    }
    if (workspaceRef.current === next) setWorkspace(next);
  }, [apiBaseUrl, clearUserWorkspace]);

  useEffect(() => {
    if (!workspace || workspaceRef.current !== workspace) return;
    const snapshot = JSON.stringify({ holdings, predictions, riskTolerance });
    AsyncStorage.setItem(workspace.key, snapshot).catch(() => {});
  }, [workspace, holdings, predictions, riskTolerance]);

  const refreshServerPortfolioRisk = useCallback(
    async (baseUrl: string, portfolioId: number, currentHoldings: HoldingItem[], request: number) => {
      if (currentHoldings.length === 0) {
        setRemoteRisk(null);
        return;
      }
      try {
        const analyzed = await analyzeRemotePortfolio(baseUrl, portfolioId);
        if (request === syncRequest.current) setRemoteRisk(analyzed);
      } catch {
        if (request === syncRequest.current) setRemoteRisk(null);
      }
    },
    [],
  );

  const syncAuthenticatedWorkspace = useCallback(
    async (overrideUrl?: string) => {
      const targetUrl = normalizeBaseUrl(overrideUrl ?? apiBaseUrl);
      if (workspaceRef.current?.baseUrl !== targetUrl) return;
      const request = ++syncRequest.current;
      try {
        const [prefs, remotePortfolios, remotePreds, remoteModels] = await Promise.all([
          fetchPreferences(targetUrl).catch(() => null),
          fetchPortfolios(targetUrl).catch(() => null),
          fetchPredictionsHistory(targetUrl, 40).catch(() => null),
          fetchModelsStatus(targetUrl).catch(() => null),
        ]);
        if (request !== syncRequest.current) return;

        if (
          prefs &&
          (prefs.risk_level === 'conservative' ||
            prefs.risk_level === 'moderate' ||
            prefs.risk_level === 'aggressive')
        ) {
          setRiskToleranceState(prefs.risk_level);
        }

        if (remoteModels) {
          setModelsStatus(remoteModels);
        }

        if (remotePreds) {
          setPredictions(remotePreds);
        }

        if (remotePortfolios) {
          let primary = remotePortfolios[0];
          if (!primary) {
            primary = await createRemotePortfolio(targetUrl, 'My Portfolio');
            if (request !== syncRequest.current) return;
          }
          setActivePortfolioId(primary.id);
          const mappedHoldings: HoldingItem[] = primary.holdings.map((h) => ({
            id: h.id ? `srv-${h.id}` : `hold-${h.ticker.toLowerCase()}`,
            server_id: h.id,
            ticker: h.ticker.toUpperCase(),
            quantity: h.quantity,
            average_cost: h.average_cost,
          }));
          setHoldings(mappedHoldings);
          await refreshServerPortfolioRisk(targetUrl, primary.id, mappedHoldings, request);
        }
      } catch {
        // Keep local cached state when backend cannot be reached.
      }
    },
    [apiBaseUrl, refreshServerPortfolioRisk],
  );

  const testBackendConnection = useCallback(
    async (overrideUrl?: string): Promise<boolean> => {
      const targetUrl = normalizeBaseUrl(overrideUrl ?? apiBaseUrl);
      const request = ++connectionCheck.current;
      setBackendStatus('checking');
      try {
        const health = await checkBackendHealth(targetUrl);
        if (request !== connectionCheck.current) return false;
        setBackendStatus('connected');
        setBackendMode(health.mode);
        setLastCheckedAt(new Date().toISOString());

        if (workspaceRef.current?.baseUrl === targetUrl) {
          void syncAuthenticatedWorkspace(targetUrl);
        } else {
          fetchModelsStatus(targetUrl)
            .then((ms) => { if (request === connectionCheck.current) setModelsStatus(ms); })
            .catch(() => {});
        }

        return true;
      } catch {
        if (request !== connectionCheck.current) return false;
        setBackendStatus('offline');
        setBackendMode(null);
        setLastCheckedAt(new Date().toISOString());
        return false;
      }
    },
    [apiBaseUrl, syncAuthenticatedWorkspace],
  );

  useEffect(() => {
    let active = true;
    async function hydrate() {
      let resolvedUrl = getDefaultApiBaseUrl();
      try {
        const storedUrl = __DEV__ ? await AsyncStorage.getItem(API_URL_KEY) : null;
        if (!active) return;

        const cleanedStored = storedUrl ? normalizeBaseUrl(storedUrl) : '';
        if (
          cleanedStored.length > 0 &&
          cleanedStored !== 'http://192.168.0.106:8000/api/v1'
        ) {
          resolvedUrl = cleanedStored;
        }
        setApiBaseUrlState(resolvedUrl);
      } catch {
        // Use the default API when the saved address is unavailable.
      } finally {
        if (active) {
          setHydrated(true);
          testBackendConnection(resolvedUrl);
        }
      }
    }
    hydrate();
    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setApiBaseUrl = useCallback(async (nextUrl: string) => {
    if (!__DEV__) throw new Error('The release server cannot be changed.');
    const cleaned = normalizeBaseUrl(nextUrl);
    setApiBaseUrlState(cleaned);
    await AsyncStorage.setItem(API_URL_KEY, cleaned).catch(() => {});
  }, []);

  const setRiskTolerance = useCallback(
    async (next: RiskTolerance) => {
      setRiskToleranceState(next);
      if (backendStatus === 'connected') {
        savePreferences(apiBaseUrl, next).catch(() => {});
      }
    },
    [apiBaseUrl, backendStatus],
  );

  const cacheBars = useCallback((ticker: string, bars: StockBar[]) => {
    const upper = ticker.trim().toUpperCase();
    if (!bars.length) return;
    setBarsCache((prev) => ({ ...prev, [upper]: bars }));
  }, []);

  const addOrUpdateHolding = useCallback(
    async (input: {
      id?: string;
      ticker: string;
      quantity: number;
      average_cost: number;
      target_weight?: number;
    }) => {
      const owner = workspaceRef.current;
      const upper = input.ticker.trim().toUpperCase();
      setBarsCache((prev) =>
        prev[upper] ? prev : { ...prev, [upper]: generateSampleBars(upper, 90) },
      );

      // Persist to SQLite via FastAPI when signed in & online
      if (backendStatus === 'connected' && activePortfolioId !== null) {
        try {
          const existingLocal = input.id
            ? holdings.find((h) => h.id === input.id)
            : holdings.find((h) => h.ticker === upper);

          if (existingLocal?.server_id && existingLocal.ticker === upper) {
            await updateRemoteHolding(apiBaseUrl, activePortfolioId, existingLocal.server_id, {
              quantity: input.quantity,
              average_cost: input.average_cost,
            });
          } else {
            await addRemoteHolding(apiBaseUrl, activePortfolioId, {
              ticker: upper,
              quantity: input.quantity,
              average_cost: input.average_cost,
            });
          }
          await syncAuthenticatedWorkspace();
          return;
        } catch {
          // Fall back to local state update below if server write fails offline
        }
      }

      if (workspaceRef.current !== owner) return;
      setHoldings((prev) => {
        let nextList: HoldingItem[];
        if (input.id) {
          nextList = prev.map((item) =>
            item.id === input.id
              ? {
                  ...item,
                  ticker: upper,
                  quantity: input.quantity,
                  average_cost: input.average_cost,
                  target_weight: input.target_weight,
                }
              : item,
          );
        } else {
          const existing = prev.find((item) => item.ticker === upper);
          if (existing) {
            nextList = prev.map((item) =>
              item.id === existing.id
                ? {
                    ...item,
                    quantity: input.quantity,
                    average_cost: input.average_cost,
                    target_weight: input.target_weight,
                  }
                : item,
            );
          } else {
            nextList = [
              ...prev,
              {
                id: `hold-${upper.toLowerCase()}-${Date.now()}`,
                ticker: upper,
                quantity: input.quantity,
                average_cost: input.average_cost,
                target_weight: input.target_weight,
              },
            ];
          }
        }
        return nextList;
      });
    },
    [activePortfolioId, apiBaseUrl, backendStatus, holdings, syncAuthenticatedWorkspace],
  );

  const deleteHolding = useCallback(
    async (id: string) => {
      const owner = workspaceRef.current;
      const target = holdings.find((h) => h.id === id);
      if (backendStatus === 'connected' && activePortfolioId !== null && target?.server_id) {
        try {
          await deleteRemoteHolding(apiBaseUrl, activePortfolioId, target.server_id);
          await syncAuthenticatedWorkspace();
          return;
        } catch {
          // Fall back to local removal
        }
      }
      if (workspaceRef.current !== owner) return;
      setHoldings((prev) => {
        const nextList = prev.filter((item) => item.id !== id);
        return nextList;
      });
    },
    [activePortfolioId, apiBaseUrl, backendStatus, holdings, syncAuthenticatedWorkspace],
  );

  const savePredictionSnapshot = useCallback(
    async (analysis: StockAnalysis): Promise<SavePredictionResult> => {
      const owner = workspaceRef.current;
      if (backendStatus === 'connected') {
        try {
          const remoteResult = await postSavePrediction(
            apiBaseUrl,
            analysis.ticker,
            analysis.as_of_session,
            analysis,
          );
          if (workspaceRef.current !== owner) return remoteResult;
          const refreshed = await fetchPredictionsHistory(apiBaseUrl, 40).catch(() => null);
          if (workspaceRef.current !== owner) return remoteResult;
          if (refreshed) {
            setPredictions(refreshed);
          } else if (remoteResult.created) {
            const nextList = [remoteResult.record, ...predictions];
            setPredictions(nextList);
          }
          return remoteResult;
        } catch {
          // Offline fallback below
        }
      }

      const existing = predictions.find(
        (p) =>
          p.ticker === analysis.ticker &&
          p.as_of_session === analysis.as_of_session &&
          p.model_version === analysis.prediction.model_version,
      );
      if (existing) {
        return { created: false, record: existing };
      }

      const record: SavedPrediction = {
        id: `pred-${Date.now()}`,
        ticker: analysis.ticker,
        as_of_session: analysis.as_of_session,
        target_session: analysis.target_session,
        direction: analysis.prediction.direction,
        probability_up: analysis.prediction.probability_up,
        calibrated: analysis.prediction.calibrated,
        model_version: analysis.prediction.model_version,
        as_of_close: analysis.last_completed_close,
        realized_close: null,
        realized_direction: null,
        outcome_status: 'pending',
        saved_at: new Date().toISOString(),
      };

      const nextList = [record, ...predictions];
      if (workspaceRef.current === owner) setPredictions(nextList);
      return { created: true, record };
    },
    [apiBaseUrl, backendStatus, predictions],
  );

  const runPortfolioOptimization = useCallback(
    async (maxSingleAssetWeight?: number): Promise<PortfolioOptimizationResult> => {
      if (backendStatus === 'connected' && activePortfolioId !== null && holdings.length > 0) {
        try {
          return await optimizeRemotePortfolio(
            apiBaseUrl,
            activePortfolioId,
            maxSingleAssetWeight,
          );
        } catch {
          // Fall back to client-side simplex optimizer when offline
        }
      }
      return optimizePortfolioLongOnly(
        holdings,
        barsCache,
        riskTolerance,
        (remoteRisk ?? computePortfolioRisk(holdings, barsCache, SAMPLE_AS_OF_SESSION, 'sample'))
          .as_of_session || SAMPLE_AS_OF_SESSION,
      );
    },
    [activePortfolioId, apiBaseUrl, backendStatus, barsCache, holdings, remoteRisk, riskTolerance],
  );

  const resetDemoData = useCallback(async () => {
    const owner = workspaceRef.current;
    setRiskToleranceState('moderate');
    setBarsCache(SAMPLE_BARS_MAP);

    if (backendStatus === 'connected') {
      try {
        await resetRemoteDemoPortfolio(apiBaseUrl);
        await syncAuthenticatedWorkspace();
        return;
      } catch {
        // Fall back to local reset
      }
    }

    if (workspaceRef.current !== owner) return;
    setHoldings(INITIAL_DEMO_HOLDINGS);
    setPredictions(INITIAL_DEMO_PREDICTIONS);
  }, [apiBaseUrl, backendStatus, syncAuthenticatedWorkspace]);

  const portfolioRisk = useMemo<PortfolioRiskMetrics>(() => {
    if (remoteRisk && holdings.length > 0 && backendStatus === 'connected') {
      return remoteRisk;
    }
    return computePortfolioRisk(
      holdings,
      barsCache,
      SAMPLE_AS_OF_SESSION,
      backendStatus === 'connected' ? 'cached' : 'sample',
    );
  }, [holdings, barsCache, backendStatus, remoteRisk]);

  const value = useMemo<AppDataContextValue>(
    () => ({
      hydrated,
      apiBaseUrl,
      backendStatus,
      backendMode,
      lastCheckedAt,
      riskTolerance,
      activePortfolioId,
      holdings,
      predictions,
      portfolioRisk,
      modelsStatus,
      barsCache,
      setApiBaseUrl,
      testBackendConnection,
      openUserWorkspace,
      syncAuthenticatedWorkspace,
      clearUserWorkspace,
      setRiskTolerance,
      addOrUpdateHolding,
      deleteHolding,
      savePredictionSnapshot,
      runPortfolioOptimization,
      cacheBars,
      resetDemoData,
    }),
    [
      hydrated,
      apiBaseUrl,
      backendStatus,
      backendMode,
      lastCheckedAt,
      riskTolerance,
      activePortfolioId,
      holdings,
      predictions,
      portfolioRisk,
      modelsStatus,
      barsCache,
      setApiBaseUrl,
      testBackendConnection,
      openUserWorkspace,
      syncAuthenticatedWorkspace,
      clearUserWorkspace,
      setRiskTolerance,
      addOrUpdateHolding,
      deleteHolding,
      savePredictionSnapshot,
      runPortfolioOptimization,
      cacheBars,
      resetDemoData,
    ],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error('useAppData must be used within an AppDataProvider');
  }
  return ctx;
}
