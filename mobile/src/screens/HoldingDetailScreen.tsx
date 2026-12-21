import React,{useState} from 'react';
import {Modal,ScrollView,Text,View} from 'react-native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {CommonActions} from '@react-navigation/native';
import {PortfolioStackParamList} from '../navigation/types';
import {useAppData} from '../context/AppDataContext';
import {useTheme} from '../theme/ThemeContext';
import {TYPOGRAPHY} from '../theme/tokens';
import {Button,Card,MetricRow,FormAlert,StateView} from '../components/ui';
import {computeAssetRiskStats,formatCurrency,formatPercent} from '../utils/finance';
import {SAMPLE_BARS_MAP,generateSampleBars} from '../data/sampleData';

export function HoldingDetailScreen({route,navigation}:NativeStackScreenProps<PortfolioStackParamList,'HoldingDetail'>){
 const {colors}=useTheme();
 const {holdings,portfolioRisk,barsCache,deleteHolding}=useAppData();
 const [confirm,setConfirm]=useState(false),[removing,setRemoving]=useState(false),[error,setError]=useState<string|null>(null);
 const holding=holdings.find(h=>h.id===route.params.holdingId);
 const stats=portfolioRisk.holdings_weights.find(h=>h.ticker===holding?.ticker);
 if(!holding)return <StateView kind="empty" title="Holding no longer available" actionLabel="Back to portfolio" onAction={()=>navigation.navigate('PortfolioHome')}/>;
 const risk=computeAssetRiskStats(barsCache[holding.ticker]??SAMPLE_BARS_MAP[holding.ticker]??generateSampleBars(holding.ticker,90));
 return <View style={{flex:1,backgroundColor:colors.background}}><ScrollView contentContainerStyle={{padding:24,gap:18,width:'100%',maxWidth:760,alignSelf:'center'}}>
  <Text style={[TYPOGRAPHY.screenTitle,{color:colors.textPrimary}]}>{holding.ticker} holding</Text>
  <Card style={{backgroundColor:colors.accentSoft,gap:8}}><Text style={[TYPOGRAPHY.body,{color:colors.textPrimary}]}>Your allocation</Text><Text style={[TYPOGRAPHY.heroMetric,{color:colors.textPrimary}]}>{formatPercent(stats?.weight??0,1)}</Text><Text style={[TYPOGRAPHY.body,{color:colors.textSecondary}]}>{formatCurrency(stats?.market_value??holding.quantity*holding.average_cost)} estimated value</Text></Card>
  <Card><MetricRow label="Shares" value={String(holding.quantity)} divider/><MetricRow label="Average cost" value={formatCurrency(holding.average_cost)} divider/><MetricRow label="Last completed close" value={formatCurrency(stats?.last_close??holding.average_cost)} divider/><MetricRow label="Annual volatility" value={formatPercent(risk.annualizedVolatility,1)} divider/><MetricRow label="Maximum drawdown" value={formatPercent(risk.maxDrawdown,1)}/></Card>
  <Text style={[TYPOGRAPHY.metadata,{color:colors.textSecondary}]}>{portfolioRisk.data_status} data · {portfolioRisk.as_of_session}</Text>
  <Button label="Edit holding" onPress={()=>navigation.navigate('AddHolding',{holdingId:holding.id})}/>
  <Button label="View stock analysis" variant="secondary" onPress={()=>navigation.dispatch(CommonActions.navigate({name:'Main',params:{screen:'MarketsTab',params:{screen:'StockDetail',params:{ticker:holding.ticker}}}}))}/>
  <Button label="Remove holding" variant="danger" onPress={()=>setConfirm(true)}/>
 </ScrollView><Modal visible={confirm} transparent animationType="fade" onRequestClose={()=>{if(!removing)setConfirm(false);}}><View style={{flex:1,backgroundColor:'#00000066',justifyContent:'flex-end',padding:24}}><Card style={{gap:16}}><Text style={[TYPOGRAPHY.screenTitle,{color:colors.textPrimary}]}>Remove {holding.ticker}?</Text><Text style={[TYPOGRAPHY.body,{color:colors.textSecondary}]}>This removes the holding from your portfolio. It does not place a trade.</Text>{error&&<FormAlert variant="error" message={error}/>}<Button label="Remove holding" variant="danger" loading={removing} onPress={async()=>{setRemoving(true);setError(null);try{await deleteHolding(holding.id);setConfirm(false);navigation.navigate('PortfolioHome');}catch(e){setError(e instanceof Error?e.message:'Could not remove this holding. Please try again.');}finally{setRemoving(false);}}}/><Button label="Keep holding" variant="secondary" disabled={removing} onPress={()=>setConfirm(false)}/></Card></View></Modal></View>;
}
