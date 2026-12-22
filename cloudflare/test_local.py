"""Contract check for a local Wrangler D1 instance on port 8774."""
import httpx,secrets
api=httpx.Client(base_url='http://127.0.0.1:8774/api/v1',timeout=35)
def check(method,path,status,token=None,**body):
 r=api.request(method,path,headers={'Authorization':'Bearer '+token} if token else {},json=body or None)
 print(method,path,r.status_code,flush=True)
 if r.status_code!=status:raise RuntimeError(str(r.status_code)+' '+r.text[:100] if not r.is_success else 'Unexpected success')
 return r.json() if r.content else None
check('GET','/health',200)
check('GET','/portfolios',401)
users=[]
for _ in range(2):
 data=dict(email='qa-'+secrets.token_hex(10)+'@example.invalid',full_name='P4 isolated test',password='Q9'+secrets.token_hex(20))
 auth=check('POST','/auth/register',201,None,**data)
 assert auth['user']['role']=='user'
 token=auth['access_token']
 check('POST','/auth/logout',204,token)
 check('GET','/auth/me',401,token)
 token=check('POST','/auth/login',200,None,email=data['email'],password=data['password'])['access_token']
 ports=check('GET','/portfolios',200,token)
 assert len(ports)==1 and ports[0]['holdings']==[]
 users.append((token,ports[0]['id']))
a,b=users
path='/portfolios/'+str(a[1])+'/holdings'
check('POST',path,404,b[0],ticker='AAPL',quantity=1,average_cost=10)
holding=check('POST',path,201,a[0],ticker='AAPL',quantity=1,average_cost=10)
assert not check('GET','/portfolios',200,b[0])[0]['holdings']
check('DELETE',path+'/'+str(holding['id']),204,a[0])
check('GET','/admin/stats',403,b[0])
p=check('POST','/predictions',200,a[0],ticker='AAPL',as_of_session='2024-11-19',target_session='2024-11-20',probability_up=.6,as_of_close=200,features=[0.1]*15)
assert p['created'] and p['direction']=='UP'
assert len(check('GET','/predictions/history',200,a[0]))==1
assert not check('GET','/predictions/history',200,b[0])
body=dict(outcomes=[dict(id=p['id'],session='2024-11-20',close=201)])
check('POST','/predictions/outcomes',204,b[0],**body)
assert check('GET','/predictions/history',200,a[0])[0]['outcome_status']=='pending'
check('POST','/predictions/outcomes',204,a[0],**body)
assert check('GET','/predictions/history',200,a[0])[0]['outcome_status']=='correct'
check('GET','/experiences/similar?prediction_id='+str(p['id']),404,b[0])
assert check('GET','/models/status',200,a[0])['models'][0]['version']=='xgb-p1-v1'
for token,_ in users:check('POST','/auth/logout',204,token)
