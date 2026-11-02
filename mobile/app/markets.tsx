import { router } from "expo-router";
import { useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { BottomNav, Card, Pill, SectionTitle } from "../components/ui";
import { colors } from "../constants/theme";
import { getStockSummary, StockSummary } from "../services/api";

const stocks = [
  ["AAPL", "Apple Inc.", "$269.00", "+1.15%", colors.green],
  ["MSFT", "Microsoft Corp.", "$510.20", "+0.82%", colors.green],
  ["NVDA", "NVIDIA Corp.", "$202.48", "-0.34%", colors.red],
  ["AMZN", "Amazon.com Inc.", "$231.82", "+0.44%", colors.green],
];

export default function Markets() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<StockSummary | null>(null);
  const [message, setMessage] = useState("");

  async function search(symbolOverride?: string) {
    const symbol = (symbolOverride || query).trim().toUpperCase();
    if (!symbol) {
      setResult(null);
      setMessage("Enter a ticker symbol first.");
      return;
    }
    if (symbol === "APPL") {
      setResult(null);
      setMessage("Did you mean AAPL? Apple Inc. uses the ticker AAPL.");
      return;
    }
    setMessage("Loading completed market data...");
    try {
      setResult(await getStockSummary(symbol));
      setMessage("");
    } catch {
      setResult(null);
      setMessage(`No completed data found for ${symbol}. Try AAPL, MSFT, or NVDA.`);
    }
  }

  function chooseTicker(ticker: string) {
    setQuery(ticker);
    setMessage("");
    setResult(null);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.overline}>EXPLORE</Text>
        <Text style={styles.heading}>Markets</Text>
        <Text style={styles.sub}>Track completed-session prices and signals.</Text>
        <View style={styles.search}>
          <Text style={styles.icon}>⌕</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => search()}
            placeholder="Search a ticker"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
          <Text onPress={() => search()} style={styles.searchAction}>Search</Text>
        </View>
        {message ? (
          <Card style={styles.messageCard}>
            <Text style={styles.message}>{message}</Text>
            {message.startsWith("Did you mean") ? (
              <Text onPress={() => search("AAPL")} style={styles.suggestion}>Search AAPL →</Text>
            ) : null}
          </Card>
        ) : null}
        {result ? (
          <Card style={styles.result} onPress={() => router.push(`/stock/${result.ticker}` as never)}>
            <Text style={styles.resultTicker}>{result.ticker}</Text>
            <Text style={styles.resultPrice}>${result.last_completed_close.toFixed(2)}</Text>
            <Text style={styles.company}>Last completed close · {result.as_of_session}</Text>
            <Pill color={colors.green} background="#E7F6EC">Provider data · USD · View history</Pill>
          </Card>
        ) : null}
        <SectionTitle title="Popular US stocks" action="Tap to search" />
        {stocks.map(([ticker, company, price, change, color]) => (
          <Card key={ticker} onPress={() => chooseTicker(ticker)} style={styles.stock}>
            <View style={styles.logo}><Text style={styles.logoText}>{ticker.slice(0, 1)}</Text></View>
            <View style={styles.stockInfo}>
              <Text style={styles.ticker}>{ticker}</Text>
              <Text style={styles.company}>{company}</Text>
            </View>
            <View style={styles.stockRight}>
              <Text style={styles.price}>{price}</Text>
              <Text style={{ color, fontWeight: "700", fontSize: 12 }}>{change}</Text>
            </View>
          </Card>
        ))}
        <Pill color={colors.blue} background={colors.softBlue}>Data as of last completed US session</Pill>
        <View style={styles.bottomSpace} />
      </ScrollView>
      <BottomNav active="markets" onNavigate={(path) => router.push(path as never)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingTop: 28 },
  overline: { color: colors.teal, fontSize: 11, fontWeight: "800", letterSpacing: 1.3 },
  heading: { color: colors.navy, fontSize: 31, fontWeight: "800", marginTop: 6 },
  sub: { color: colors.muted, marginTop: 7 },
  search: { height: 52, marginTop: 24, marginBottom: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", paddingHorizontal: 14 },
  icon: { fontSize: 25, color: colors.muted },
  input: { flex: 1, marginLeft: 8, color: colors.text },
  searchAction: { color: colors.teal, fontWeight: "800", fontSize: 12 },
  messageCard: { marginBottom: 16, borderLeftWidth: 3, borderLeftColor: colors.amber },
  message: { color: colors.muted, fontSize: 12 },
  suggestion: { color: colors.teal, fontWeight: "800", fontSize: 12, marginTop: 10 },
  result: { marginBottom: 24, borderLeftWidth: 3, borderLeftColor: colors.teal },
  resultTicker: { color: colors.navy, fontSize: 19, fontWeight: "800" },
  resultPrice: { color: colors.navy, fontSize: 32, fontWeight: "800", marginTop: 8 },
  company: { color: colors.muted, fontSize: 12, marginTop: 4 },
  stock: { flexDirection: "row", alignItems: "center", marginBottom: 10, padding: 14 },
  logo: { height: 42, width: 42, borderRadius: 13, backgroundColor: colors.softBlue, alignItems: "center", justifyContent: "center" },
  logoText: { color: colors.blue, fontWeight: "800", fontSize: 18 },
  stockInfo: { flex: 1, marginLeft: 12 },
  ticker: { color: colors.navy, fontSize: 16, fontWeight: "800" },
  stockRight: { alignItems: "flex-end" },
  price: { color: colors.navy, fontSize: 16, fontWeight: "700" },
  bottomSpace: { height: 100 },
});
