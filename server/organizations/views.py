from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from .models import Membership, Organization
from .permissions import IsOrgAdminOrOwner, IsOrgMember, IsOrgOwner
from .serializers import (
    InviteMemberSerializer,
    MembershipSerializer,
    MembershipUpdateSerializer,
    WorkspaceSerializer,
)

User = get_user_model()


class WorkspaceViewSet(ModelViewSet):
    serializer_class = WorkspaceSerializer
    lookup_field = 'slug'
    http_method_names = ('get', 'post', 'patch', 'delete', 'head', 'options')

    def get_permissions(self):
        if self.action == 'destroy':
            return [IsAuthenticated(), IsOrgOwner()]
        if self.action in ('invite',):
            return [IsAuthenticated(), IsOrgAdminOrOwner()]
        return [IsAuthenticated()]

    def get_queryset(self):
        return Organization.objects.filter(memberships__user=self.request.user)

    def perform_create(self, serializer):
        org = serializer.save()
        Membership.objects.create(
            organization=org,
            user=self.request.user,
            role=Membership.OWNER,
        )

    def destroy(self, request, *args, **kwargs):
        org = self.get_object()
        org.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['get'], url_path='members')
    def members(self, request, slug=None):
        org = self.get_object()
        qs = org.memberships.select_related('user').all()
        return Response(MembershipSerializer(qs, many=True).data)

    @action(detail=True, methods=['post'], url_path='members/invite')
    def invite(self, request, slug=None):
        org = self.get_object()
        serializer = InviteMemberSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email']
        role = serializer.validated_data['role']

        user = User.objects.filter(email=email).first()
        if not user:
            from .models import PendingInvite
            from django.core.mail import send_mail
            from django.conf import settings as django_settings
            PendingInvite.objects.update_or_create(
                email=email, organization=org,
                defaults={'role': role, 'invited_by': request.user},
            )
            frontend_url = getattr(django_settings, 'FRONTEND_URL', 'http://localhost:3000')
            signup_url = f'{frontend_url}/register?email={email}'
            _inviter = request.user.full_name or request.user.email
            _plain = (
                f'Hi,\n\n'
                f'{_inviter} has invited you to join "{org.name}" on Momentum.\n\n'
                f'Create your free account to get started:\n{signup_url}\n\n'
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
            <h1 style="margin:0 0 8px;font-size:24px;font-weight:700;color:#0f172a;">You're invited to join {org.name}</h1>
            <p style="margin:0 0 24px;font-size:15px;color:#475569;line-height:1.6;">
              <strong>{_inviter}</strong> has invited you to collaborate on <strong>{org.name}</strong>'s workspace on Momentum.
            </p>
            <a href="{signup_url}"
               style="display:inline-block;background:#6366f1;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:14px 28px;border-radius:8px;margin-bottom:28px;">
              Accept Invitation &rarr;
            </a>
            <p style="margin:0;font-size:13px;color:#94a3b8;">If you weren't expecting this invitation, you can safely ignore this email.</p>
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
            try:
                send_mail(
                    subject=f"You're invited to join {org.name} on Momentum",
                    message=_plain,
                    html_message=_html,
                    from_email=getattr(django_settings, 'DEFAULT_FROM_EMAIL', 'noreply@momentum.dev'),
                    recipient_list=[email],
                    fail_silently=False,
                )
            except Exception:
                pass
            return Response({'detail': 'Invitation sent.'}, status=status.HTTP_200_OK)
        membership, created = Membership.objects.get_or_create(
            organization=org, user=user,
            defaults={'role': role},
        )
        if not created:
            return Response(
                {'error': {'code': 'already_member', 'message': 'User is already a member.'}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(MembershipSerializer(membership).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get'], url_path='pending-invites',
            permission_classes=[IsAuthenticated, IsOrgAdminOrOwner])
    def pending_invites(self, request, slug=None):
        from .models import PendingInvite
        org = self.get_object()
        invites = PendingInvite.objects.filter(organization=org).select_related('invited_by').order_by('-created_at')
        data = [
            {
                'id': str(i.id),
                'email': i.email,
                'role': i.role,
                'invited_by': i.invited_by.full_name or i.invited_by.email,
                'created_at': i.created_at.isoformat(),
            }
            for i in invites
        ]
        return Response(data)

    @action(detail=True, methods=['get', 'post'], url_path='notify-owner')
    def notify_owner(self, request, slug=None):
        from django.utils import timezone
        from datetime import timedelta
        from notifications.models import Notification

        COOLDOWN_HOURS = 8
        org = self.get_object()
        requester = request.user

        # Find the most recent team_request notification sent by this requester
        existing = (
            Notification.objects
            .filter(organization=org, type='team_request', data__requester_email=requester.email)
            .order_by('-created_at')
            .first()
        )

        if request.method == 'GET':
            if not existing:
                return Response({'pending': False, 'requested_at': None, 'can_remind_at': None})
            can_remind_at = existing.created_at + timedelta(hours=COOLDOWN_HOURS)
            return Response({
                'pending': True,
                'requested_at': existing.created_at.isoformat(),
                'can_remind_at': can_remind_at.isoformat(),
            })

        # POST — check cooldown
        if existing:
            can_remind_at = existing.created_at + timedelta(hours=COOLDOWN_HOURS)
            if timezone.now() < can_remind_at:
                return Response(
                    {'detail': 'Already sent', 'can_remind_at': can_remind_at.isoformat()},
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )
            # Cooldown expired — bump step_count on existing notification so admins see it's a reminder
            existing.step_count = (existing.step_count or 1) + 1
            existing.save(update_fields=['step_count', 'updated_at'])

        owners_and_admins = Membership.objects.filter(
            organization=org,
            role__in=[Membership.OWNER, Membership.ADMIN],
        ).select_related('user').exclude(user=requester)

        from channels.layers import get_channel_layer
        from asgiref.sync import async_to_sync
        channel_layer = get_channel_layer()

        for m in owners_and_admins:
            notif = Notification.objects.create(
                recipient=m.user,
                organization=org,
                type='team_request',
                title=f'{requester.full_name or requester.email} is requesting to join a team in {org.name}',
                data={
                    'requester_email': requester.email,
                    'requester_name': requester.full_name or requester.email,
                    'workspace': org.name,
                },
            )
            if channel_layer:
                try:
                    async_to_sync(channel_layer.group_send)(
                        f'user_{m.user.id}',
                        {
                            'type': 'notification.push',
                            'notification': {
                                'id': str(notif.id),
                                'type': notif.type,
                                'title': notif.title,
                                'data': notif.data,
                                'is_read': False,
                                'created_at': notif.created_at.isoformat(),
                            },
                        },
                    )
                except Exception:
                    pass

        return Response({'detail': 'Owners notified.'}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['delete'], url_path='pending-invites/(?P<invite_id>[^/.]+)',
            permission_classes=[IsAuthenticated, IsOrgAdminOrOwner])
    def cancel_invite(self, request, slug=None, invite_id=None):
        from .models import PendingInvite
        org = self.get_object()
        try:
            invite = PendingInvite.objects.get(id=invite_id, organization=org)
            invite.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        except PendingInvite.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)


class MembershipViewSet(ModelViewSet):
    serializer_class = MembershipSerializer
    http_method_names = ('get', 'patch', 'delete', 'head', 'options')

    def get_permissions(self):
        if self.action in ('partial_update', 'destroy'):
            return [IsAuthenticated(), IsOrgMember(), IsOrgAdminOrOwner()]
        return [IsAuthenticated(), IsOrgMember()]

    def get_queryset(self):
        org = self.request.organization
        if not org:
            return Membership.objects.none()
        return org.memberships.select_related('user').all()

    def partial_update(self, request, *args, **kwargs):
        membership = self.get_object()
        serializer = MembershipUpdateSerializer(membership, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(MembershipSerializer(membership).data)
