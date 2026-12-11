import React from 'react';
import {ScrollView,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {BottomTabNavigationProp} from '@react-navigation/bottom-tabs';
import {RootTabParamList} from '../navigation/types';
import {useTheme} from '../theme/ThemeContext';
import {useAppData} from '../context/AppDataContext';
import {TYPOGRAPHY} from '../theme/tokens';
import {AllocationMap,AtlasHeader} from '../components/Atlas';
import {Button,Card,OfflineBanner,StateView} from '../components/ui';
import {formatCurrency,formatPercent,getRiskMaxWeightCap} from '../utils/finance';

export function HomeScreen(){
 const {colors}=useTheme();
 const navigation=useNavigation<BottomTabNavigationProp<RootTabParamList,'HomeTab'>>();
 const {hydrated,holdings,portfolioRisk,riskTolerance,backendStatus,testBackendConnection}=useAppData();
 const largest=[...portfolioRisk.holdings_weights].sort((a,b)=>b.weight-a.weight)[0];
 const cap=getRiskMaxWeightCap(riskTolerance,Math.max(holdings.length,1));
 const manage=()=>navigation.navigate('PortfolioTab',{screen:'PortfolioHome'});
 const select=(ticker:string)=>{const holding=holdings.find(h=>h.ticker===ticker);navigation.navigate('PortfolioTab',holding?{screen:'HoldingDetail',params:{holdingId:holding.id}}:{screen:'PortfolioHome'});};
 return <SafeAreaView edges={['top']} style={{flex:1,backgroundColor:colors.background}}>
  <ScrollView contentContainerStyle={{padding:24,gap:16,paddingBottom:32,width:'100%',maxWidth:760,alignSelf:'center'}}>
   <AtlasHeader title="Overview"/>
   <OfflineBanner visible={backendStatus==='offline'} onRetry={()=>{testBackendConnection();}}/>
   {!hydrated?<StateView kind="loading"/>:holdings.length===0?<StateView kind="empty" title="Your portfolio starts here" message="Add a holding to see how your investments fit together." actionLabel="Add your first holding" onAction={()=>navigation.navigate('PortfolioTab',{screen:'AddHolding'})}/>:<>
    <View><Text style={[TYPOGRAPHY.body,{color:colors.textSecondary}]}>Portfolio value</Text><Text style={[TYPOGRAPHY.heroMetric,{color:colors.textPrimary}]}>{formatCurrency(portfolioRisk.total_estimated_value)}</Text><Text style={[TYPOGRAPHY.metadata,{color:colors.textSecondary}]}>{portfolioRisk.data_status==='sample'?'Sample data':'Estimated from completed sessions'} · {portfolioRisk.as_of_session}</Text></View>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={[TYPOGRAPHY.sectionHeader,{color:colors.textPrimary}]}>Your allocation</Text><Button label="Manage" variant="secondary" onPress={manage}/></View>
    <AllocationMap holdings={portfolioRisk.holdings_weights} onSelect={select}/>
    <View style={{flexDirection:'row',gap:12}}><Card style={{flex:1}}><Text style={[TYPOGRAPHY.metadata,{color:colors.textSecondary}]}>Annual volatility</Text><Text style={[TYPOGRAPHY.screenTitle,{color:colors.textPrimary}]}>{formatPercent(portfolioRisk.annualized_volatility,1)}</Text></Card><Card style={{flex:1}}><Text style={[TYPOGRAPHY.metadata,{color:colors.textSecondary}]}>Risk profile</Text><Text style={[TYPOGRAPHY.sectionHeader,{color:colors.textPrimary,textTransform:'capitalize',marginTop:8}]}>{riskTolerance}</Text></Card></View>
   </>}
  </ScrollView>
  {hydrated&&holdings.length>0&&<View style={{paddingHorizontal:24,paddingVertical:16,gap:8,backgroundColor:colors.surface,borderTopLeftRadius:24,borderTopRightRadius:24}}><Text style={[TYPOGRAPHY.sectionHeader,{color:colors.textPrimary}]}>{largest&&largest.weight>cap?'A little more balance?':'See the whole picture'}</Text><Text style={[TYPOGRAPHY.body,{color:colors.textSecondary}]}>{largest&&largest.weight>cap?`${largest.ticker} makes up ${formatPercent(largest.weight,0)} of your portfolio, above your ${formatPercent(cap,0)} concentration cap.`:'Explore your holdings and compare a more diversified allocation.'}</Text><Button label={largest&&largest.weight>cap?`Review ${largest.ticker} holding`:'Review portfolio'} onPress={()=>largest&&largest.weight>cap?select(largest.ticker):manage()}/></View>}
 </SafeAreaView>;
}
