"""HTTP regression test. Use only a fresh, disposable seeded demo database."""
import base64
import http.cookiejar
import json
import os
import re
import struct
import zlib
import urllib.error
import urllib.parse
import urllib.request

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
    'transactions', 'financial-reports', 'disputes', 'refund-approval', 'announcements', 'staff-accounts',
}
for module in ('seller-approvals', 'seller-accounts', 'storefronts', 'checkout',
               'categories', 'subcategories', 'brands', 'attributes', 'tags'):
    admin.send('portal-list', status=403, module=module)
    admin.send('portal-update', {'action': 'update'}, status=403, module=module)
for employee in (support, finance):
    assert {entry['key'] for entry in employee.send('portal')['roles']} == {'support', 'finance'}
    employee.send('portal-list', status=403, module='financial-reports')
demo_payments = {row['order_no']: row for row in finance.send('portal-list', module='payments')['rows']}
for order_no in ('M10-DEMO-5', 'M10-DEMO-6'):
    payment = demo_payments[order_no]
    assert payment['status'] == 'pending', 'Use a fresh demo database.'
    verified = finance.send('portal-update', {'action': 'verify', 'id': payment['id']}, module='payments')
    assert verified['reference'].startswith('MITHI-PAYMENT-')
items = customer.send('overview')['items']
assert len(items) == 2, 'Both requests should be eligible after Finance verifies their payments.'
item = items[0]['id']
data = dict(item=item, kind='return', reason='Damaged item', note='Handle cracked on arrival.')
def file_request(data, photo, expected_status=200):
    parts = [
        '--fixture\r\nContent-Disposition: form-data; name="' + key + '"\r\n\r\n' + str(value) + '\r\n'
        for key, value in data.items()
    ]
    body = (''.join(parts).encode()
            + b'--fixture\r\nContent-Disposition: form-data; name="evidence"; filename="item.png"\r\n'
            + b'Content-Type: image/png\r\n\r\n' + photo + b'\r\n--fixture--\r\n')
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
# A second request exercises the approval and finance workflow.
data.update(item=items[1]['id'],kind='refund')
other = file_request(data, png)['id']
finance.act(other,'record',409)
support.act(other,'escalate')
support.act(other,'approve',409)
admin.act(other,'approve')
assert admin.send('detail',id=case)['status']=='rejected'
finance.act(other,'record')
finished = admin.send('detail',id=other)
assert finished['status']=='refunded' and len(finished['history'])==4
assert re.fullmatch(rf'MITHI-PAYOUT-{other}-[0-9A-F]{{12}}', finished['external_reference'])
finance.act(other,'record',409)
assert admin.send('detail',id=other)['external_reference'] == finished['external_reference']
customer.send('logout',{})
assert customer.send('session')['user'] is None
customer.send('overview',status=401)
seller.token='invalid'
seller.send('logout',{},403)
print('PASS: five roles, evidence, both request types, dispute, history, payout, duplicate and CSRF checks.')
