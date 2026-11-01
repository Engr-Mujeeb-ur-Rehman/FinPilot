import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Card, OutlineButton, Pill } from "../../components/ui";
import { colors } from "../../constants/theme";
import { getStockHistory, StockHistory } from "../../services/api";

export default function StockDetail() {
  const { ticker } = useLocalSearchParams<{ ticker: string }>();
  const symbol = (ticker || "").toUpperCase();
  const [history, setHistory] = useState<StockHistory | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getStockHistory(symbol).then(setHistory).catch(() => setError("History is currently unavailable."));
  }, [symbol]);

  const latest = history?.bars[history.bars.length - 1];
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text onPress={() => router.back()} style={styles.back}>Back to markets</Text>
        <Text style={styles.overline}>COMPLETED SESSION DATA</Text>
        <Text style={styles.heading}>{symbol}</Text>
        {error ? <Text style={styles.message}>{error}</Text> : null}
        {latest ? <Card style={styles.hero}><Text style={styles.price}>${latest.close.toFixed(2)}</Text><Text style={styles.muted}>Close on {latest.session}</Text><Pill color={colors.green} background="#E7F6EC">Provider data · USD</Pill></Card> : <Text style={styles.message}>Loading history...</Text>}
        {history?.bars.slice(-5).reverse().map((bar) => <Card key={bar.session} style={styles.row}><View><Text style={styles.date}>{bar.session}</Text><Text style={styles.muted}>Volume {bar.volume.toLocaleString()}</Text></View><Text style={styles.close}>${bar.close.toFixed(2)}</Text></Card>)}
        <OutlineButton onPress={() => router.back()}>Return to markets</OutlineButton>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingTop: 28 },
  back: { color: colors.teal, fontWeight: "700", marginBottom: 28 },
  overline: { color: colors.teal, fontSize: 11, fontWeight: "800", letterSpacing: 1.3 },
  heading: { color: colors.navy, fontSize: 31, fontWeight: "800", marginTop: 6 },
  hero: { marginTop: 20, marginBottom: 18, borderLeftWidth: 3, borderLeftColor: colors.teal },
  price: { color: colors.navy, fontSize: 34, fontWeight: "800", marginBottom: 6 },
  muted: { color: colors.muted, fontSize: 12, marginBottom: 12 },
  message: { color: colors.muted, marginVertical: 20 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  date: { color: colors.navy, fontWeight: "700", marginBottom: 4 },
  close: { color: colors.navy, fontSize: 17, fontWeight: "800" },
});
