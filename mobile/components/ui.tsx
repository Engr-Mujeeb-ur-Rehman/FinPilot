import { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, shadows } from "../constants/theme";

export function Card({ children, style, onPress }: { children: ReactNode; style?: object; onPress?: () => void }) {
  if (onPress) {
    return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, style, pressed && styles.pressed]}>{children}</Pressable>;
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Pill({ children, color = colors.teal, background = colors.softTeal }: { children: ReactNode; color?: string; background?: string }) {
  return <View style={[styles.pill, { backgroundColor: background }]}><Text style={[styles.pillText, { color }]}>{children}</Text></View>;
}

export function PrimaryButton({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}><Text style={styles.primaryText}>{children}</Text></Pressable>;
}

export function OutlineButton({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.outlineButton, pressed && styles.pressed]}><Text style={styles.outlineText}>{children}</Text></Pressable>;
}

export function SectionTitle({ title, action }: { title: string; action?: string }) {
  return <View style={styles.sectionRow}><Text style={styles.sectionTitle}>{title}</Text>{action ? <Text style={styles.action}>{action}</Text> : null}</View>;
}

export function BottomNav({ active, onNavigate }: { active: string; onNavigate: (path: string) => void }) {
  const items = [["home", "⌂", "Home"], ["markets", "⌁", "Markets"], ["portfolio", "◫", "Portfolio"], ["insights", "◒", "Insights"], ["profile", "◉", "Profile"]];
  return <View style={styles.nav}>{items.map(([path, icon, label]) => <Pressable key={path} onPress={() => onNavigate(`/${path}`)} style={styles.navItem}><Text style={[styles.navIcon, active === path && styles.navActive]}>{icon}</Text><Text style={[styles.navLabel, active === path && styles.navActive]}>{label}</Text></Pressable>)}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.border, padding: 16, ...shadows.card },
  pill: { alignSelf: "flex-start", borderRadius: 6, paddingHorizontal: 9, paddingVertical: 5 },
  pillText: { fontSize: 12, fontWeight: "700" },
  primaryButton: { minHeight: 46, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.teal, paddingHorizontal: 20 },
  primaryText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  outlineButton: { minHeight: 46, borderRadius: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.teal, paddingHorizontal: 20, backgroundColor: colors.surface },
  outlineText: { color: colors.teal, fontSize: 15, fontWeight: "700" },
  pressed: { opacity: 0.78 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: "700" },
  action: { color: colors.teal, fontSize: 13, fontWeight: "700" },
  nav: { position: "absolute", bottom: 0, left: 0, right: 0, flexDirection: "row", justifyContent: "space-around", paddingTop: 10, paddingBottom: 22, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  navItem: { alignItems: "center", minWidth: 56 },
  navIcon: { color: colors.muted, fontSize: 20, lineHeight: 24 },
  navLabel: { color: colors.muted, fontSize: 11, marginTop: 3 },
  navActive: { color: colors.teal, fontWeight: "700" },
});
