from rest_framework import mixins, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from core.permissions import OrgScopedPermission
from organizations.permissions import IsOrgMember
from .models import Notification
from .serializers import NotificationSerializer


class NotificationViewSet(mixins.ListModelMixin, GenericViewSet):
    permission_classes = (IsAuthenticated, OrgScopedPermission, IsOrgMember)
    serializer_class = NotificationSerializer

    def get_queryset(self):
        return (
            Notification.objects.filter(
                recipient=self.request.user,
                organization=self.request.organization,
                is_archived=False,
            )
            .select_related('issue')
            .order_by('-updated_at')[:100]
        )

    def list(self, request, *args, **kwargs):
        qs = self.get_queryset()
        serializer = self.get_serializer(qs, many=True)
        unread_count = Notification.objects.filter(
            recipient=request.user,
            organization=request.organization,
            is_read=False,
            is_archived=False,
        ).count()
        return Response({
            'results': serializer.data,
            'unread_count': unread_count,
        })

    def _owned_qs(self):
        """Unsliced queryset of the caller's own notifications. get_queryset is
        sliced/filtered for the list view and cannot be filtered further, so
        delete operations use this instead. Scopes strictly to the requester."""
        return Notification.objects.filter(
            recipient=self.request.user,
            organization=self.request.organization,
        )

    def destroy(self, request, pk=None):
        """Permanently delete one of the caller's own notifications."""
        deleted, _ = self._owned_qs().filter(pk=pk).delete()
        if not deleted:
            return Response(status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=['post'], url_path='clear-all')
    def clear_all(self, request):
        """Permanently delete all of the caller's own notifications."""
        self._owned_qs().delete()
        return Response({'status': 'ok'})

    @action(detail=False, methods=['post'], url_path='mark-read')
    def mark_read(self, request):
        """Mark all active notifications as read."""
        Notification.objects.filter(
            recipient=request.user,
            organization=request.organization,
            is_read=False,
            is_archived=False,
        ).update(is_read=True)
        return Response({'status': 'ok'})

    @action(detail=True, methods=['post'], url_path='mark-read')
    def mark_one_read(self, request, pk=None):
        """Mark a single notification as read."""
        notif = self.get_object()
        notif.is_read = True
        notif.save(update_fields=['is_read'])
        return Response(NotificationSerializer(notif).data)

    @action(detail=True, methods=['post'], url_path='archive')
    def archive_one(self, request, pk=None):
        """Archive (dismiss) a single notification."""
        notif = self.get_object()
        notif.is_archived = True
        notif.is_read = True
        notif.save(update_fields=['is_archived', 'is_read', 'updated_at'])
        return Response({'status': 'ok'})

    @action(detail=False, methods=['post'], url_path='archive-all')
    def archive_all(self, request):
        """Archive all active notifications (Mark all as read)."""
        Notification.objects.filter(
            recipient=request.user,
            organization=request.organization,
            is_archived=False,
        ).update(is_archived=True, is_read=True)
        return Response({'status': 'ok'})
