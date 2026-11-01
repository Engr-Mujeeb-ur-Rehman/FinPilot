import { router } from "expo-router";
import { useState } from "react";
import { Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { colors } from "../constants/theme";
import { PrimaryButton } from "../components/ui";

const slides = [
  { eyebrow: "UNDERSTAND THE MARKET", title: "Signals made easier to understand.", body: "Explore completed market data, technical indicators, and clear context without pretending to know the future.", icon: "✦", color: colors.blue },
  { eyebrow: "MANAGE YOUR RISK", title: "See your portfolio more clearly.", body: "Review concentration and risk using simple, educational portfolio insights based on your holdings.", icon: "◈", color: colors.amber },
  { eyebrow: "LEARN OVER TIME", title: "Track predictions honestly.", body: "Compare saved model estimates with completed outcomes. FinPilot is educational information, not investment advice.", icon: "↗", color: colors.purple },
];

export default function Onboarding() {
  const [index, setIndex] = useState(0);
  const slide = slides[index];
  return <SafeAreaView style={styles.safe}><View style={styles.container}>
    <View style={styles.top}><Text style={styles.brand}>finpilot</Text><Pressable onPress={() => router.replace("/home")}><Text style={styles.skip}>Skip</Text></Pressable></View>
    <View style={[styles.illustration, { backgroundColor: `${slide.color}18` }]}><Text style={[styles.illustrationIcon, { color: slide.color }]}>{slide.icon}</Text><View style={[styles.orbit, { borderColor: `${slide.color}40` }]} /></View>
    <Text style={[styles.eyebrow, { color: slide.color }]}>{slide.eyebrow}</Text><Text style={styles.title}>{slide.title}</Text><Text style={styles.body}>{slide.body}</Text>
    <View style={styles.dots}>{slides.map((_, i) => <View key={i} style={[styles.dot, i === index && { width: 24, backgroundColor: slide.color }]} />)}</View>
    <PrimaryButton onPress={() => index < slides.length - 1 ? setIndex(index + 1) : router.replace("/home")}>{index === slides.length - 1 ? "Enter FinPilot" : "Continue"}</PrimaryButton>
  </View></SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, container: { flex: 1, padding: 24, justifyContent: "space-between" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, brand: { color: colors.navy, fontSize: 24, fontWeight: "800" }, skip: { color: colors.muted, fontSize: 14, fontWeight: "600" },
  illustration: { height: 220, borderRadius: 12, alignItems: "center", justifyContent: "center", position: "relative", backgroundColor: "#EFE7DF" }, illustrationIcon: { fontSize: 72, fontWeight: "200" }, orbit: { position: "absolute", width: 160, height: 160, borderRadius: 95, borderWidth: 1 },
  eyebrow: { fontSize: 11, fontWeight: "800", letterSpacing: 1.4, marginTop: 22 }, title: { color: colors.navy, fontSize: 29, lineHeight: 36, fontWeight: "800", marginTop: 10 }, body: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 14 },
  dots: { flexDirection: "row", gap: 7, marginBottom: 20 }, dot: { height: 6, width: 6, borderRadius: 5, backgroundColor: colors.border },
});
