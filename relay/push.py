"""Optional generic notifications. Provider errors never roll back a publication."""
import json
import os
import re
import time
from pathlib import Path

MESSAGE = 'Open Juriva to check for updates.'


def send(destination):
    import httpx
    provider, token = destination.split(':', 1)
    env = os.environ
    if provider == 'apns':
        import jwt
        key = Path(env['JURIVA_APNS_P8']).read_bytes()
        auth = jwt.encode({'iss': env['JURIVA_APNS_TEAM'], 'iat': int(time.time())},
                          key, algorithm='ES256', headers={'kid': env['JURIVA_APNS_KEY_ID']})
        host = ('api.push.apple.com' if env.get('JURIVA_APNS_MODE') == 'production'
                else 'api.sandbox.push.apple.com')
        url = f'https://{host}/3/device/{token}'
        headers = {'authorization': f'bearer {auth}', 'apns-push-type': 'alert',
                   'apns-topic': env.get('JURIVA_APNS_TOPIC', 'com.juriva.briefreader'),
                   'apns-expiration': '0', 'apns-collapse-id': 'juriva-update'}
        body = {'aps': {'alert': {'title': 'Juriva', 'body': MESSAGE}}}
    elif provider == 'fcm':
        from google.auth.transport.requests import Request
        from google.oauth2.service_account import Credentials
        info = json.loads(Path(env['JURIVA_FCM_FILE']).read_text())
        project = info['project_id']
        if not re.fullmatch('[a-z0-9-]+', project) or info['token_uri'] != 'https://oauth2.googleapis.com/token':
            raise ValueError('Invalid Firebase credentials configuration.')
        credentials = Credentials.from_service_account_info(
            info, scopes=['https://www.googleapis.com/auth/firebase.messaging'])
        request = Request()

        def exchange(**kwargs):
            kwargs.update(timeout=6, allow_redirects=False)
            return request(**kwargs)

        credentials.refresh(exchange)
        url = f'https://fcm.googleapis.com/v1/projects/{project}/messages:send'
        headers = {'authorization': f'Bearer {credentials.token}'}
        body = {'message': {'token': token, 'notification': {'title': 'Juriva', 'body': MESSAGE},
                            'android': {'collapse_key': 'juriva-update', 'ttl': '300s'}}}
    else:
        return False
    with httpx.Client(http2=True, timeout=7, follow_redirects=False, trust_env=False) as client:
        return client.post(url, headers=headers, json=body).status_code == 200
