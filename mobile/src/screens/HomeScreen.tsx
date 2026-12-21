import React, { useState } from 'react';
import {ScrollView,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {BottomTabNavigationProp} from '@react-navigation/bottom-tabs';
import {RootTabParamList} from '../navigation/types';
import {useTheme} from '../theme/ThemeContext';
import {useAppData} from '../context/AppDataContext';
import {TYPOGRAPHY} from '../theme/tokens';
import {AllocationMap,AtlasHeader} from '../components/Atlas';
import {Button,Card,OfflineBanner,StateView,TextField} from '../components/ui';
import {formatCurrency,formatPercent,getRiskMaxWeightCap,validateTickerInput} from '../utils/finance';

export function HomeScreen(){
 const {colors}=useTheme();
 const navigation=useNavigation<BottomTabNavigationProp<RootTabParamList,'HomeTab'>>();
 const {hydrated,holdings,portfolioRisk,riskTolerance,backendStatus,testBackendConnection}=useAppData();
 const [ticker, setTicker] = useState('');
 const [tickerError, setTickerError] = useState<string | null>(null);
 const assessRisk = () => {
   const check = validateTickerInput(ticker);
   if (!check.valid) {
     setTickerError(check.error ?? 'Enter a stock ticker, such as AAPL.');
     return;
   }
   navigation.navigate('MarketsTab', {
     screen: 'StockDetail',
     params: { ticker: check.cleaned, riskRequest: Date.now() },
     initial: false,
   });
 };
 const largest=[...portfolioRisk.holdings_weights].sort((a,b)=>b.weight-a.weight)[0];
 const cap=getRiskMaxWeightCap(riskTolerance,Math.max(holdings.length,1));
 const manage=()=>navigation.navigate('PortfolioTab',{screen:'PortfolioHome'});
 const select=(ticker:string)=>{const holding=holdings.find(h=>h.ticker===ticker);navigation.navigate('PortfolioTab',holding?{screen:'HoldingDetail',params:{holdingId:holding.id}}:{screen:'PortfolioHome'});};
 return <SafeAreaView edges={['top']} style={{flex:1,backgroundColor:colors.background}}>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:24,gap:16,paddingBottom:32,width:'100%',maxWidth:760,alignSelf:'center'}}>
   <AtlasHeader title="Overview"/>
   <OfflineBanner visible={backendStatus==='offline'} onRetry={()=>{testBackendConnection();}}/>
   <Card style={{ backgroundColor: colors.accentSoft, gap: 14 }}>
    <Text style={[TYPOGRAPHY.screenTitle, { color: colors.textPrimary }]}>Investment risk</Text>
    <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
      Check a stock against the loss you can afford before deciding how much to invest.
    </Text>
    <TextField
      label="Stock ticker"
      placeholder="e.g. AAPL"
      value={ticker}
      onChangeText={(value) => { setTicker(value.toUpperCase()); setTickerError(null); }}
      onSubmitEditing={assessRisk}
      error={tickerError}
      autoCapitalize="characters"
      autoCorrect={false}
      returnKeyType="go"
    />
    <Button label="Assess investment risk" onPress={assessRisk} />
   </Card>
   <Text style={[TYPOGRAPHY.sectionHeader,{color:colors.textPrimary}]}>Portfolio</Text>
   {!hydrated?<StateView kind="loading"/>:holdings.length===0?<Card style={{gap:8}}><Text style={[TYPOGRAPHY.body,{color:colors.textSecondary}]}>Add holdings to track your allocation and portfolio risk.</Text><Button label="Add a holding" variant="secondary" onPress={()=>navigation.navigate('PortfolioTab',{screen:'AddHolding'})}/></Card>:<>
    <View><Text style={[TYPOGRAPHY.body,{color:colors.textSecondary}]}>Portfolio value</Text><Text style={[TYPOGRAPHY.heroMetric,{color:colors.textPrimary}]}>{formatCurrency(portfolioRisk.total_estimated_value)}</Text><Text style={[TYPOGRAPHY.metadata,{color:colors.textSecondary}]}>{portfolioRisk.data_status==='sample'?'Sample data':'Estimated from completed sessions'} · {portfolioRisk.as_of_session}</Text></View>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={[TYPOGRAPHY.sectionHeader,{color:colors.textPrimary}]}>Your allocation</Text><Button label="Manage" variant="secondary" onPress={manage}/></View>
    <AllocationMap holdings={portfolioRisk.holdings_weights} onSelect={select}/>
    <View style={{flexDirection:'row',gap:12}}><Card style={{flex:1}}><Text style={[TYPOGRAPHY.metadata,{color:colors.textSecondary}]}>Annual volatility</Text><Text style={[TYPOGRAPHY.screenTitle,{color:colors.textPrimary}]}>{formatPercent(portfolioRisk.annualized_volatility,1)}</Text></Card><Card style={{flex:1}}><Text style={[TYPOGRAPHY.metadata,{color:colors.textSecondary}]}>Risk profile</Text><Text style={[TYPOGRAPHY.sectionHeader,{color:colors.textPrimary,textTransform:'capitalize',marginTop:8}]}>{riskTolerance}</Text></Card></View>
   </>}
  {hydrated&&holdings.length>0&&<Card style={{gap:8}}><Text style={[TYPOGRAPHY.sectionHeader,{color:colors.textPrimary}]}>{largest&&largest.weight>cap?'Portfolio concentration':'Portfolio review'}</Text><Text style={[TYPOGRAPHY.body,{color:colors.textSecondary}]}>{largest&&largest.weight>cap?`${largest.ticker} makes up ${formatPercent(largest.weight,0)} of your portfolio, above your ${formatPercent(cap,0)} concentration cap.`:'Explore your holdings and compare a more diversified allocation.'}</Text><Button variant="secondary" label={largest&&largest.weight>cap?`Review ${largest.ticker} holding`:'Review portfolio'} onPress={()=>largest&&largest.weight>cap?select(largest.ticker):manage()}/></Card>}
  </ScrollView>
 </SafeAreaView>;
}
