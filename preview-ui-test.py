from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
from urllib.parse import urlparse
from datetime import datetime,timedelta,timezone
import json,threading
root=Path(__file__).parent.resolve()
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(root),**kw)
 def log_message(self,*a):pass
 def do_GET(self):
  p=self.path.split('?')[0]
  if p!='/' and not (root/p.lstrip('/')).exists() and (root/(p.lstrip('/')+'.html')).exists():self.path=p+'.html'
  return super().do_GET()
srv=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=srv.serve_forever,daemon=True).start();url='http://127.0.0.1:'+str(srv.server_port)
future=(datetime.now(timezone.utc)+timedelta(days=10)).isoformat()
item=lambda slug,title,**kwargs:dict(slug=slug,title=title,description='Synthetic data; only a fictional test.',version='fictional-v1',**kwargs)
fixture={'forms':[item('audit-demo','Fictional free audit',fields=[dict(id='industry',label='Industry',type='select',required=True,options=['Test sector']),dict(id='number',label='Staff number',type='number',required=True),dict(id='agree',label='I understand the sample',type='checkbox',required=True)])],'events':[item('event-demo','Fictional event',registration_open=True,occurrences=[dict(id='occ-1',start_at=future,registration_open=True,capacity_remaining=5),dict(id='occ-2',start_at=future,registration_open=False,capacity_remaining=0)])],'products':[item('book-demo','Fictional book',available=True,checkout_mode='test_only',price_minor=500000,currency='NGN')],'booking-types':[item('booking-demo','Fictional consultation',timezone='Africa/Lagos',duration_minutes=20)],'content':[item('program-demo','Fictional programme',kind='programme',form_slug='audit-demo')]}
def run(browser,width):
 ctx=browser.new_context(viewport={'width':width,'height':844});posts=[];external=[];errors=[];mode={'healthy':True,'badoutcome':False}
 def mock(r):
  u=r.request.url
  if not u.startswith(url+'/'):external.append(u);r.abort();return
  p=urlparse(u).path
  if not p.startswith('/api/v1/public/'):r.continue_();return
  key=p[len('/api/v1/public/'):].split('/');method=r.request.method
  if key==['preview-status']: data={'preview':True,'synthetic_only':True,'live_payments':not mode['healthy'],'external_sends':False}
  elif method=='GET':
   arr=fixture[key[0]]
   if len(key)==3 and key[-1]=='slots':data={'items':[dict(start_at=future,end_at=future,timezone='Africa/Lagos')]}
   elif len(key)==1:data={'items':arr}
   else:data={'item':next(x for x in arr if x['slug']==key[1])}
  else:
   body=r.request.post_data_json;posts.append((key,body))
   status={'submissions':'received','register':'registered','orders':'pending_test','book':'requested'}[key[-1]]
   data={'reference':'TEST-001','status': 'unexpected' if mode['badoutcome'] else status,'id':'fixture-id'}
  r.fulfill(status=200,content_type='application/json',body=json.dumps(data))
 ctx.route('**/*',mock);page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
 def go(path):page.goto(url+path);expect(page.get_by_text('Isolated preview service connected',exact=False)).to_be_visible();assert page.evaluate('document.documentElement.scrollWidth')<=width
 def fill_contact():
  page.locator('[name=contact_name]').fill('Fictional Test');page.locator('[name=contact_email]').fill('fictional@example.test');page.locator('[name=request_consent]').check()
 def outcome(label):expect(page.get_by_text('Reference: TEST-001')).to_be_visible(timeout=5000);expect(page.get_by_text('No live payment, external notification',exact=False)).to_be_visible();assert page.locator('button[type=submit]').is_disabled()
 go('/');expect(page.get_by_text('Fictional book',exact=True)).to_be_visible();page.screenshot(path=f'/tmp/affluent-home-{width}.png',full_page=True);
 go('/survey?slug=audit-demo');expect(page.get_by_text('Fictional free audit')).to_be_visible();page.screenshot(path=f'/tmp/affluent-form-{width}.png',full_page=True);fill_contact();page.locator('[name=answer_industry]').select_option('Test sector');page.locator('[name=answer_number]').fill('3');page.locator('[name=answer_agree]').check();page.get_by_role('button',name='Submit test request').click();outcome('received');assert posts[-1][1]['answers']=={'industry':'Test sector','number':3,'agree':True};assert posts[-1][1]['consent']=={'marketing':False} and posts[-1][1]['version']=='fictional-v1'
 go('/events?slug=event-demo');expect(page.get_by_text('Registration closed or not available.')).to_be_visible();fill_contact();page.get_by_role('button',name='Register for test event').click();outcome('registered');assert posts[-1][1]['occurrence_id']=='occ-1'
 go('/product?slug=book-demo');expect(page.get_by_text('Fictional book')).to_be_visible();page.get_by_role('link',name='View purchase options').click();expect(page.get_by_text('No live payment or order',exact=False)).to_be_visible();fill_contact();page.locator('[name=quantity]').select_option('2');page.get_by_role('button',name='Create test order').click();outcome('pending_test');assert posts[-1][1]['quantity']==2
 go('/booking?slug=booking-demo');expect(page.get_by_text('Fictional consultation')).to_be_visible();page.screenshot(path=f'/tmp/affluent-booking-{width}.png',full_page=True);fill_contact();page.locator('[name=date]').fill(future[:10]);expect(page.locator('.slot')).to_be_visible();page.locator('.slot').click();page.get_by_role('button',name='Request test booking').click();outcome('requested');expect(page.get_by_text('Pending owner review',exact=True)).to_be_visible();assert posts[-1][1]['start_at']==future
 go('/program?slug=program-demo');expect(page.get_by_role('link',name='View application')).to_be_visible()
 assert len(posts)==4 and len(set(x[1]['idempotency_key'] for x in posts))==4
 go('/survey?slug=audit-demo');fill_contact();page.locator('[name=answer_industry]').select_option('Test sector');page.locator('[name=answer_number]').fill('3');page.locator('[name=answer_agree]').check()
 page.locator('[name=contact_email]').fill('fictional@invalid.test');page.get_by_role('button',name='Submit test request').click();expect(page.get_by_text('Use fictional preview details',exact=False)).to_be_visible();assert len(posts)==4
 page.locator('[name=contact_email]').fill('fictional@example.test');mode['badoutcome']=True;page.get_by_role('button',name='Submit test request').click();expect(page.get_by_text('did not confirm the expected outcome',exact=False)).to_be_visible();assert len(posts)==5;retry_key=posts[-1][1]['idempotency_key']
 mode['badoutcome']=False;page.get_by_role('button',name='Submit test request').click();outcome('received');assert len(posts)==6 and posts[-1][1]['idempotency_key']==retry_key
 mode['healthy']=False;page.goto(url+'/survey?slug=audit-demo');expect(page.get_by_text('Preview not connected')).to_be_visible();assert page.locator('button[type=submit]').count()==0 and len(posts)==6
 assert not external and not errors,(external,errors)
 print('PASS',width,'published catalog/form schema, event closed gate, test checkout, slot selection/booking pending, programme link, health gate; 6 mock writes incl 2 same-idempotency retry; invalid domain blocked and unknown result no false success')
 ctx.close()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-gpu'])
 for w in (390,1440):run(b,w)
 b.close()
srv.shutdown()
