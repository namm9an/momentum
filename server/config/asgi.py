import os

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings.development')

from django.core.asgi import get_asgi_application
from channels.routing import ProtocolTypeRouter, URLRouter
from realtime.routing import websocket_urlpatterns
from realtime.middleware import JWTAuthMiddleware

# AllowedHostsOriginValidator is omitted — JWT auth in JWTAuthMiddleware is
# sufficient, and the origin validator rejects valid IP-based origins in production.
application = ProtocolTypeRouter({
    'http': get_asgi_application(),
    'websocket': JWTAuthMiddleware(
        URLRouter(websocket_urlpatterns)
    ),
})
