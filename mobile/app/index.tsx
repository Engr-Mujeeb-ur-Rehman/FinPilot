import { router } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { colors } from "../constants/theme";

export default function Index() {
  useEffect(() => { const timer = setTimeout(() => router.replace("/onboarding"), 700); return () => clearTimeout(timer); }, []);
  return <View style={styles.container}><View style={styles.logo}><Text style={styles.mark}>◒</Text></View><Text style={styles.title}>finpilot</Text><Text style={styles.subtitle}>Predict · Understand · Manage risk</Text><ActivityIndicator color={colors.teal} style={styles.loader} /><Text style={styles.caption}>Educational decision support</Text></View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: colors.background }, logo: { height: 64, width: 64, borderRadius: 12, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center" }, mark: { color: "#FFFFFF", fontSize: 36 }, title: { marginTop: 20, fontSize: 38, fontWeight: "800", color: colors.navy, letterSpacing: 1 }, subtitle: { marginTop: 8, color: colors.muted, textAlign: "center", fontSize: 15 }, loader: { marginTop: 48 }, caption: { position: "absolute", bottom: 32, color: colors.muted, fontSize: 12 }
});
