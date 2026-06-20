from rest_framework import serializers
from .models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    issue_id = serializers.UUIDField(source='issue.id', read_only=True, allow_null=True)

    class Meta:
        model = Notification
        fields = ('id', 'type', 'title', 'data', 'is_read', 'is_archived', 'step_count', 'issue_id', 'created_at', 'updated_at')
        read_only_fields = ('id', 'type', 'title', 'data', 'step_count', 'issue_id', 'created_at', 'updated_at')
