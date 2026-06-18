import hashlib

from django.core.cache import cache
from django.core.mail import send_mail
from django.conf import settings
from rest_framework import status, viewsets, mixins
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError

from .models import User, Favorite
from .serializers import LoginSerializer, UserSerializer, SendOTPSerializer, VerifyOTPSerializer, FavoriteSerializer
from .tokens import (
    REFRESH_COOKIE_NAME,
    clear_refresh_cookie,
    get_tokens_for_user,
    set_refresh_cookie,
)


def _provision_membership_and_notify(user):
    """Attach a freshly-verified user to the E2E workspace, honoring any
    PendingInvite role (owner/admin/member) and consuming it, then notify
    existing admins. Mirrors the original RegisterView semantics so the
    OTP signup path keeps identical role + notification behavior.
    """
    try:
        from organizations.models import Organization, Membership, PendingInvite
        from notifications.tasks import fan_out_notification, send_welcome_email
        from django.db import transaction
        org = Organization.objects.get(slug='e2e-networks')
    except Organization.DoesNotExist:
        return

    # Honor a pending invite's role on self-signup, then consume it.
    invite = PendingInvite.objects.filter(email__iexact=user.email, organization=org).first()
    Membership.objects.get_or_create(
        user=user, organization=org,
        defaults={'role': invite.role if invite else 'member'},
    )
    if invite:
        invite.delete()

    _uid = str(user.id)
    _org_name = org.name
    _furl = getattr(settings, 'FRONTEND_URL', 'http://localhost:3000')
    transaction.on_commit(lambda: send_welcome_email.delay(_uid, _org_name, _furl))

    admin_ids = list(
        Membership.objects.filter(organization=org, role__in=['admin', 'owner'])
        .exclude(user=user)
        .values_list('user_id', flat=True)
    )
    if admin_ids:
        _name = user.full_name or user.email
        _admin_ids_str = [str(i) for i in admin_ids]
        _org_id_str = str(org.id)
        _user_id_str = str(user.id)
        _user_email = user.email
        _user_full_name = user.full_name or ''
        transaction.on_commit(lambda: fan_out_notification.delay(
            recipient_ids=_admin_ids_str,
            org_id=_org_id_str,
            issue_id=None,
            notif_type='member.joined',
            title=f'{_name} joined the workspace',
            data={'user_id': _user_id_str, 'email': _user_email, 'full_name': _user_full_name},
        ))


class LoginView(APIView):
    permission_classes = (AllowAny,)

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']
        tokens = get_tokens_for_user(user)
        response = Response(
            {'user': UserSerializer(user).data, 'access': tokens['access']},
        )
        set_refresh_cookie(response, tokens['refresh'])
        return response


class RefreshView(APIView):
    permission_classes = (AllowAny,)

    def post(self, request):
        raw = request.COOKIES.get(REFRESH_COOKIE_NAME)
        if not raw:
            return Response(
                {'error': {'code': 'missing_token', 'message': 'Refresh token cookie not found.'}},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        try:
            refresh = RefreshToken(raw)
            access = str(refresh.access_token)
        except TokenError as exc:
            return Response(
                {'error': {'code': 'invalid_token', 'message': str(exc)}},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        response = Response({'access': access})
        set_refresh_cookie(response, str(refresh))
        return response


class LogoutView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    def post(self, request):
        raw = request.COOKIES.get(REFRESH_COOKIE_NAME)
        if raw:
            try:
                RefreshToken(raw).blacklist()
            except Exception:
                pass
        response = Response(status=status.HTTP_204_NO_CONTENT)
        clear_refresh_cookie(response)
        return response


class MeView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = UserSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class SendOTPView(APIView):
    permission_classes = (AllowAny,)

    def post(self, request):
        serializer = SendOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data.get('email', '')
        if not email.lower().endswith('@e2enetworks.com'):
            return Response(
                {'detail': 'Sign-up is restricted to E2E Networks email addresses (@e2enetworks.com).'},
                status=status.HTTP_403_FORBIDDEN,
            )

        if not User.objects.filter(email=email).exists():
            from organizations.models import PendingInvite
            if not PendingInvite.objects.filter(email__iexact=email).exists():
                return Response(
                    {"error": "You need an invitation to join. Contact your workspace admin."},
                    status=status.HTTP_403_FORBIDDEN,
                )

        rate_key = f"otp_send_{hashlib.md5(email.lower().encode()).hexdigest()}"
        cache.add(rate_key, 0, 600)
        attempts = cache.incr(rate_key)
        if attempts > 5:
            return Response(
                {'detail': 'Too many attempts. Try again in 10 minutes.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        otp = serializer.save()
        email_sent = False
        try:
            _name = otp.full_name or otp.email
            _code = otp.otp_code
            _plain = (
                f'Hi {_name},\n\n'
                f'Your Momentum verification code is: {_code}\n\n'
                f'This code expires in 10 minutes. Do not share it with anyone.\n\n'
                f'— The Momentum Team'
            )
            _html = f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Inter,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 16px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
        <tr>
          <td style="background:#0f172a;padding:32px 40px;">
            <span style="color:#ffffff;font-size:22px;font-weight:700;letter-spacing:-0.5px;">Momentum</span>
          </td>
        </tr>
        <tr>
          <td style="padding:40px 40px 32px;">
            <h1 style="margin:0 0 8px;font-size:24px;font-weight:700;color:#0f172a;">Your verification code</h1>
            <p style="margin:0 0 28px;font-size:15px;color:#475569;line-height:1.6;">Hi {_name}, use the code below to complete your sign-up. It expires in <strong>10 minutes</strong>.</p>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:24px;text-align:center;margin-bottom:28px;">
              <span style="font-size:40px;font-weight:800;letter-spacing:10px;color:#0f172a;">{_code}</span>
            </div>
            <p style="margin:0;font-size:13px;color:#94a3b8;">If you didn't request this code, you can safely ignore this email.</p>
          </td>
        </tr>
        <tr><td style="padding:0 40px;"><hr style="border:none;border-top:1px solid #e2e8f0;margin:0;"></td></tr>
        <tr>
          <td style="padding:20px 40px;font-size:12px;color:#94a3b8;text-align:center;">
            &copy; 2025 Momentum &middot; E2E Networks
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""
            send_mail(
                subject='Your Momentum verification code',
                message=_plain,
                html_message=_html,
                from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@momentum.dev'),
                recipient_list=[otp.email],
                fail_silently=False,
            )
            email_sent = True
        except Exception:
            pass
        return Response({
            'detail': 'OTP sent.' if email_sent else 'Email delivery is currently unavailable. Contact an administrator.',
        }, status=status.HTTP_200_OK)


class VerifyOTPView(APIView):
    permission_classes = (AllowAny,)

    def post(self, request):
        email = request.data.get('email', '')
        verify_key = f"otp_verify_{hashlib.md5(email.lower().encode()).hexdigest()}"
        cache.add(verify_key, 0, 600)
        attempts = cache.incr(verify_key)
        if attempts > 5:
            return Response(
                {'detail': 'Too many attempts. Try again in 10 minutes.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        serializer = VerifyOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        cache.delete(verify_key)

        # Honors PendingInvite roles (owner/admin) + notifies admins, matching
        # the retired RegisterView path so OTP signup does not regress roles.
        _provision_membership_and_notify(user)

        tokens = get_tokens_for_user(user)
        response = Response(
            {'user': UserSerializer(user).data, 'access': tokens['access']},
            status=status.HTTP_201_CREATED,
        )
        set_refresh_cookie(response, tokens['refresh'])
        return response


class FavoriteViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    permission_classes = (IsAuthenticated,)
    serializer_class = FavoriteSerializer

    def get_queryset(self):
        org = self.request.organization
        if not org:
            return Favorite.objects.none()
        return Favorite.objects.filter(user=self.request.user, organization=org)

    def perform_create(self, serializer):
        org = self.request.organization
        if not org:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('Organization context required.')
        serializer.save(user=self.request.user, organization=org)

    def create(self, request, *args, **kwargs):
        org = request.organization
        if not org:
            return Response({'error': 'Organization context required.'}, status=status.HTTP_400_BAD_REQUEST)
        existing = Favorite.objects.filter(
            user=request.user,
            organization=org,
            target_type=request.data.get('target_type'),
            target_id=request.data.get('target_id'),
        ).first()
        if existing:
            return Response(FavoriteSerializer(existing).data, status=status.HTTP_200_OK)
        return super().create(request, *args, **kwargs)
