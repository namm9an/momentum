from django.conf import settings
from django.db import models
from django.db.models import Q

from core.models import BaseModel


class Notification(BaseModel):
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='notifications',
    )
    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='notifications',
    )
    issue = models.ForeignKey(
        'issues.Issue',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notifications',
    )
    type = models.CharField(max_length=50)
    title = models.CharField(max_length=255)
    data = models.JSONField(default=dict)
    is_read = models.BooleanField(default=False)
    is_archived = models.BooleanField(default=False)
    step_count = models.IntegerField(default=1)

    class Meta:
        db_table = 'notifications_notification'
        ordering = ['-updated_at']
        indexes = [
            models.Index(
                fields=['recipient', 'is_archived', '-updated_at'],
                name='notif_recipient_active_idx',
            ),
        ]
        constraints = []

    def __str__(self):
        return f'{self.type} → {self.recipient.email}'
