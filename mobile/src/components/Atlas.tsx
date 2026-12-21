import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { RootTabParamList } from '../navigation/types';
import { useTheme } from '../theme/ThemeContext';
import { TYPOGRAPHY } from '../theme/tokens';
import { formatPercent } from '../utils/finance';

export function AtlasHeader({title, subtitle}: {title: string; subtitle?: string}) {
 const {colors}=useTheme();
 const navigation=useNavigation<BottomTabNavigationProp<RootTabParamList>>();
 return <View style={{gap:5}}><View style={styles.header}><Text accessibilityRole="header" style={[TYPOGRAPHY.screenTitle,{color:colors.textPrimary,flex:1}]}>{title}</Text><Pressable accessibilityRole="button" onPress={()=>navigation.navigate('ProfileTab')} style={styles.account}><Text style={[TYPOGRAPHY.metadata,{color:colors.textPrimary}]}>My account</Text></Pressable></View>{subtitle&&<Text style={[TYPOGRAPHY.body,{color:colors.textSecondary}]}>{subtitle}</Text>}</View>;
}
export function AtlasRow({title,detail,value,onPress}: {title:string;detail?:string;value?:string;onPress:()=>void}) {
 const {colors}=useTheme();
 return <Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>[styles.row,{borderBottomColor:colors.border,opacity:pressed?.65:1}]}><View style={{flex:1,gap:4}}><Text style={[TYPOGRAPHY.bodyStrong,{color:colors.textPrimary}]}>{title}</Text>{detail&&<Text style={[TYPOGRAPHY.metadata,{color:colors.textSecondary}]}>{detail}</Text>}</View>{value&&<Text style={[TYPOGRAPHY.bodyStrong,{color:colors.textPrimary}]}>{value}</Text>}<Feather name="chevron-right" size={18} color={colors.textSecondary}/></Pressable>;
}
export type Allocation={ticker:string;weight:number};
/** Small positions are grouped to preserve readable, tappable labels. */
export function allocationTiles(holdings:Allocation[]):Allocation[]{
 const sorted=holdings.filter(h=>Number.isFinite(h.weight)&&h.weight>0).sort((a,b)=>b.weight-a.weight);
 if(sorted.length<=3)return sorted;
 return [...sorted.slice(0,2),{ticker:`${sorted.length-2} more`,weight:sorted.slice(2).reduce((sum,h)=>sum+h.weight,0)}];
}
export function AllocationMap({holdings,onSelect}:{holdings:Allocation[];onSelect:(ticker:string)=>void}){
 const {isDark}=useTheme();const tiles=allocationTiles(holdings);
 const tile=(item:Allocation,index:number)=><Pressable key={item.ticker} onPress={()=>onSelect(item.ticker)} accessibilityRole="button" accessibilityLabel={`${item.ticker}, ${formatPercent(item.weight,1)} of portfolio. View holding.`} style={({pressed})=>[styles.tile,{flex:Math.max(item.weight,.22),backgroundColor:index===0?(isDark?'#CEED9A':'#263E35'):index===1?(isDark?'#354F3F':'#CEED9A'):(isDark?'#655D4D':'#E5DBCA'),opacity:pressed?.8:1}]}><Text style={[TYPOGRAPHY.bodyStrong,{color:index===0&&!isDark||index>0&&isDark?'#F5F3ED':'#26382F'}]}>{item.ticker}</Text><Text style={[TYPOGRAPHY.screenTitle,{color:index===0&&!isDark||index>0&&isDark?'#F5F3ED':'#26382F'}]}>{formatPercent(item.weight,0)}</Text></Pressable>;
 if(!tiles.length)return null;
 return <View style={styles.map}>{tile(tiles[0],0)}{tiles.length>1&&<View style={{flex:Math.max(1-tiles[0].weight,.38),gap:6}}>{tiles.slice(1).map((item,index)=>tile(item,index+1))}</View>}</View>;
}
const styles=StyleSheet.create({header:{flexDirection:'row',alignItems:'center',gap:12},account:{minHeight:44,justifyContent:'center'},row:{flexDirection:'row',alignItems:'center',gap:12,minHeight:72,paddingVertical:14,borderBottomWidth:StyleSheet.hairlineWidth},map:{height:208,flexDirection:'row',gap:6},tile:{borderRadius:18,padding:18,justifyContent:'space-between',minWidth:100}});
