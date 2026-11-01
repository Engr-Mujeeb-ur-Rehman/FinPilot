import { API_BASE_URL } from "../constants/config";

export type HealthResponse = {
  status: string;
  api_version: string;
  mode: string;
};

export type StockSummary = {
  ticker: string;
  currency: string;
  source: string;
  as_of_session: string;
  last_completed_close: number;
  retrieved_at: string;
  data_status: string;
};

export type StockBar = {
  session: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type StockHistory = {
  ticker: string;
  currency: string;
  source: string;
  period: string;
  retrieved_at: string;
  bars: StockBar[];
  data_status: string;
};

export async function getHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/health`);
  if (!response.ok) {
    throw new Error(`Backend returned ${response.status}`);
  }
  return response.json() as Promise<HealthResponse>;
}

export async function getStockSummary(ticker: string): Promise<StockSummary> {
  const response = await fetch(`${API_BASE_URL}/stocks/${ticker.trim().toUpperCase()}`);
  if (!response.ok) throw new Error("Stock data is unavailable");
  return response.json() as Promise<StockSummary>;
}

export async function getStockHistory(ticker: string, period = "1mo"): Promise<StockHistory> {
  const response = await fetch(
    `${API_BASE_URL}/stocks/${ticker.trim().toUpperCase()}/history?period=${period}`,
  );
  if (!response.ok) throw new Error("Stock history is unavailable");
  return response.json() as Promise<StockHistory>;
}
