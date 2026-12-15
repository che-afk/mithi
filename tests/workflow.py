"""HTTP regression test. Use only a fresh, disposable seeded demo database."""
import base64
import http.cookiejar
import json
import os
import struct
import zlib
import urllib.error
import urllib.parse
import urllib.request
import uuid

SITE = os.environ.get('TEST_URL')
EMPLOYEE_SITE = os.environ.get('TEST_EMPLOYEE_URL', SITE or 'http://127.0.0.1:8080').rstrip('/')
ADMIN_SITE = os.environ.get('TEST_ADMIN_URL', SITE or 'http://127.0.0.1:8081').rstrip('/')
MARKET_SITE = os.environ.get('TEST_MARKETPLACE_URL', 'http://127.0.0.1:8001').rstrip('/')
SELLER_SITE = os.environ.get('TEST_SELLER_URL', 'http://127.0.0.1:8002').rstrip('/')
PASSWORD = os.getenv('DEMO_PASSWORD') or 'Pass123'
MARKETPLACE_EMAILS = {'customer': 'mayacustomer@gmail.com', 'seller': 'linaseller@gmail.com'}
STAFF = {
    'admin': ('alexadministrator@email.com', 'admin123', 'administrator'),
    'support': ('raecustomersupportstaff@email.com', 'CSmithi123', 'employee'),
    'finance': ('nicofinancestaff@email.com', 'Fmithi123', 'employee'),
}


class Client:
    def __init__(self, role):
        jar = http.cookiejar.CookieJar()
        self.http = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
        if role in STAFF:
            self.site = ADMIN_SITE if role == 'admin' else EMPLOYEE_SITE
        else:
            self.site = SELLER_SITE if role == 'seller' else MARKET_SITE
        self.api = self.site + ('/api.php?' if role in STAFF else '/resolution/api.php?')
        self.token = self.send('session')['token']
        if role in STAFF:
            email, password, portal = STAFF[role]
            credentials = dict(email=email, password=password, portal=portal)
            other_portal = 'employee' if portal == 'administrator' else 'administrator'
            other_site = ADMIN_SITE if other_portal == 'administrator' else EMPLOYEE_SITE
            with self.http.open(f'{self.site}/{portal}-login.php') as page:
                assert f'{other_portal}-login.php'.encode() not in page.read()
            wrong_port_status = 403 if other_site != self.site else 401
            self.send('login', dict(credentials, portal=other_portal, loginRole=role), wrong_port_status)
            assert self.send('session')['user'] is None
            result = self.send('login', credentials)
            assert result['landing'] == portal+'.php'
            with self.http.open(f'{self.site}/{portal}.php') as page:
                assert page.geturl() == f'{self.site}/{portal}.php'
            if other_site != self.site:
                for path in (f'{other_portal}.php', f'{other_portal}-login.php', f'login.html?portal={other_portal}'):
                    try:
                        self.http.open(f'{self.site}/{path}').close()
                    except urllib.error.HTTPError as error:
                        assert error.code == 404 and error.headers.get('Location') is None
                    else:
                        raise AssertionError(f'{path} was reachable on {self.site}')
            else:
                with self.http.open(f'{self.site}/{other_portal}.php') as page:
                    assert page.geturl() == f'{other_site}/{other_portal}-login.php'
        else:
            assert self.send('session')['user'] is None
            body = json.dumps(dict(action='login', identifier=MARKETPLACE_EMAILS[role], password=PASSWORD)).encode()
            request = urllib.request.Request(self.site+'/api/login.php', data=body,
                                             headers={'Content-Type': 'application/json'})
            assert json.load(self.http.open(request))['success']
            result = self.send('session')
        self.token = result['token']
        assert result['user']['role'] == role

    def send(self, route, data=None, status=200, **params):
        url = self.api + urllib.parse.urlencode(dict(route=route, **params))
        headers = {}
        if data is not None:
            headers['X-CSRF-Token'] = self.token
            data = urllib.parse.urlencode(data).encode()
        req = urllib.request.Request(url, data=data, headers=headers)
        try:
            result = self.http.open(req)
        except urllib.error.HTTPError as error:
            result = error
        body = result.read()
        assert result.status == status, (route, result.status, body)
        return json.loads(body)

    def act(self, case, action, status=200, **extra):
        return self.send('action', dict(action=action, note='Workflow test note', **extra), status, id=case)


customer, seller, support, finance, admin = map(Client, ['customer','seller','support','finance','admin'])
admin_portal = admin.send('portal')
assert {entry['key'] for entry in admin_portal['roles']} == {'admin'}
assert {module['key'] for module in admin_portal['modules']} == {
    'transactions', 'financial-reports', 'disputes', 'refund-approval', 'refund-automation', 'refund-automation-logs',
    'announcements', 'staff-accounts',
}
for module in ('seller-approvals', 'seller-accounts', 'storefronts', 'checkout',
               'categories', 'subcategories', 'brands', 'attributes', 'tags'):
    admin.send('portal-list', status=403, module=module)
    admin.send('portal-update', {'action': 'update'}, status=403, module=module)
for employee in (support, finance):
    assert {entry['key'] for entry in employee.send('portal')['roles']} == {'support', 'finance'}
    employee.send('portal-list', status=403, module='financial-reports')
    employee.send('portal-list', status=403, module='refund-automation')
    employee.send('portal-update', {'action': 'update-policy'}, 403, module='refund-automation')

configuration = admin.send('portal-list', module='refund-automation')
ceramics = next(row for row in configuration['rows'] if row['name'] == 'Ceramics')
assert ceramics['effective_profile'] == 'fragile'
policy = dict(action='update-policy', is_enabled=1, automatic_limit='500.00', support_limit='500.00',
              recent_request_limit=25, **{'eligible_reasons[]': 'Damaged item'})
admin.send('portal-update', dict(policy, support_limit='499.99'), 422, module='refund-automation')
admin.send('portal-update', policy, module='refund-automation')
demo_payments = {row['order_no']: row for row in finance.send('portal-list', module='payments')['rows']}
for order_no in ('M10-DEMO-5', 'M10-DEMO-6'):
    payment = demo_payments[order_no]
    assert payment['status'] == 'pending', 'Use a fresh demo database.'
    verified = finance.send('portal-update', {'action': 'verify', 'id': payment['id']}, module='payments')
    assert verified['reference'].startswith('MITHI-PAYMENT-')
items = customer.send('overview')['items']
assert len(items) == 2, 'Both requests should be eligible after Finance verifies their payments.'
items = {item['order_no']: item['id'] for item in items}
item = items['M10-DEMO-5']
data = dict(item=item, kind='return', reason='Damaged item', note='Handle cracked on arrival.')
def file_request(data, photo, expected_status=200, packaging=None):
    parts = [
        '--fixture\r\nContent-Disposition: form-data; name="' + key + '"\r\n\r\n' + str(value) + '\r\n'
        for key, value in data.items()
    ]
    uploads = [('evidence', photo)]
    if packaging is not None:
        uploads.append(('packaging_evidence', packaging))
    body = ''.join(parts).encode()
    for field, image in uploads:
        body += (f'--fixture\r\nContent-Disposition: form-data; name="{field}"; filename="item.png"\r\n'
                 'Content-Type: image/png\r\n\r\n').encode() + image + b'\r\n'
    body += b'--fixture--\r\n'
    request = urllib.request.Request(customer.api + 'route=submit', data=body, headers={
        'Content-Type': 'multipart/form-data; boundary=fixture',
        'X-CSRF-Token': customer.token,
    })
    try:
        response = customer.http.open(request)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        payload = response.read()
        assert response.status == expected_status, (response.status, payload)
        return json.loads(payload)


customer.send('submit', data, 422)
file_request(data, b'not an image', 422)
# Add a valid PNG text chunk so the fixture exceeds the former 1 MB database limit.
png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aLgAAAABJRU5ErkJggg==')
text_chunk = b'tEXtComment\x00' + b'x' * (1536 * 1024)
png = png[:-12] + struct.pack('>I', len(text_chunk) - 4) + text_chunk + struct.pack('>I', zlib.crc32(text_chunk)) + png[-12:]
case = file_request(data, png)['id']
assert admin.send('detail', id=case)['automation_result'] == 'admin_review'
admin.send('portal-update', dict(policy, support_limit='3000.00'), module='refund-automation')
photo = customer.send('detail',id=case)['evidence'][0]
assert seller.http.open(seller.api+urllib.parse.urlencode(dict(route='photo',id=case,photo=photo))).read()==png
file_request(data, png, 409)
customer.act(case,'approve',409)
seller.act(case,'respond')
admin.act(case,'reject',409)
support.act(case,'escalate')
support.act(case,'escalate',409)
admin.act(case,'reject')
customer.act(case,'dispute')
admin.act(case,'reject',409)
support.act(case,'support-note')
support.act(case,'escalate')
admin.act(case,'reject')
customer.act(case,'dispute',409)
def distinct_photo(label):
    chunk = b'tEXtComment\x00' + label.encode()
    return png[:-12] + struct.pack('>I',len(chunk)-4) + chunk + struct.pack('>I',zlib.crc32(chunk)) + png[-12:]

# A fragile item with one photo requires review. Finance can confirm only a started payout.
data.update(item=items['M10-DEMO-6'], kind='refund', condition='as_received', requested_amount='100.00')
other = file_request(data, distinct_photo('manual item'))['id']
detail = admin.send('detail', id=other)
assert detail['automation_result'] == 'support_review' and 'packaging' in detail['automation_reason']
finance.act(other,'record',409)
support.act(other,'escalate')
support.act(other,'approve',409)
assert admin.send('detail', id=other)['workflow_status'] == 'pending_admin_approval'
admin.act(other,'approve')
assert admin.send('detail',id=case)['status']=='rejected'
finance.act(other, 'start-payout', payout_attempt=0)
finance.act(other, 'record', 422, payout_attempt=1)
finance.act(other, 'record', payout_attempt=1, external_reference='DEMO-CONFIRMED-MANUAL')
finished = admin.send('detail',id=other)
assert finished['status'] == 'refunded' and finished['approval_source'] == 'administrator'
assert finished['external_reference'] == 'DEMO-CONFIRMED-MANUAL'
finance.act(other,'record',409,payout_attempt=1)
assert admin.send('detail',id=other)['external_reference'] == finished['external_reference']

remaining = next(item for item in customer.send('overview')['items'] if item['order_no'] == 'M10-DEMO-6')
assert float(remaining['refundable_amount']) == 290
# The requested P100 meets the new limit even though the paid item value is higher.
admin.send('portal-update', dict(policy, support_limit='3000.00', automatic_limit='100.00'), module='refund-automation')
data['submission_key'] = str(uuid.uuid4())
file_request(dict(data, requested_amount='290.01'), distinct_photo('item'), 422)
approved = file_request(data, distinct_photo('item'), packaging=distinct_photo('packaging'))
assert approved['workflow_status'] == 'auto_approved' and approved['approval_source'] == 'system'
automatic = approved['id']
logged = admin.send('detail', id=automatic)
assert float(logged['automatic_limit']) == 100 and float(logged['refundable_item_value']) > 100
assert file_request(data, distinct_photo('item'), packaging=distinct_photo('packaging'))['id'] == automatic
detail = customer.send('detail', id=automatic)
assert detail['external_reference'] is None and len(detail['evidence']) == 2
assert detail['history'][-1]['name'] == 'System' and 'automation_reason' not in detail
support.act(automatic, 'escalate', 409)
finance.act(automatic, 'start-payout', payout_attempt=0)
admin.act(automatic, 'override', 409)
assert customer.send('detail', id=automatic)['workflow_status'] == 'processing'
finance.act(automatic, 'fail-payout', payout_attempt=1)
assert customer.send('detail', id=automatic)['workflow_status'] == 'failed'
finance.act(automatic, 'start-payout', payout_attempt=1)
finance.act(automatic, 'record', 409, payout_attempt=1, external_reference='STALE-ATTEMPT')
finance.act(automatic, 'record', 409, payout_attempt=2, external_reference='DEMO-CONFIRMED-MANUAL')
finance.act(automatic, 'record', payout_attempt=2, external_reference='DEMO-CONFIRMED-AUTOMATIC')
assert customer.send('detail', id=automatic)['workflow_status'] == 'refunded'
assert file_request(data, distinct_photo('item'), packaging=distinct_photo('packaging'))['id'] == automatic

data['submission_key'] = str(uuid.uuid4())
overridden = file_request(data, distinct_photo('final item'), packaging=distinct_photo('final packaging'))['id']
admin.act(overridden, 'override')
assert customer.send('detail', id=overridden)['workflow_status'] == 'rejected'
assert admin.send('detail', id=overridden)['automation_result'] == 'auto_approved'
customer.send('logout',{})
assert customer.send('session')['user'] is None
customer.send('overview',status=401)
seller.token='invalid'
seller.send('logout',{},403)
print('PASS: five roles, automation policy, manual and automatic approvals, evidence, disputes, partial refunds, payout retry, idempotency, and CSRF.')
