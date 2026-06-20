import logging

import django.db
import kombu.exceptions
from asgiref.sync import async_to_sync
from celery import shared_task
from channels.layers import get_channel_layer

logger = logging.getLogger(__name__)


def _build_email_content(notif_type: str, title: str, data: dict):
    identifier   = data.get('identifier', '')
    issue_title  = data.get('issue_title', '')
    actor_name   = data.get('actor_name', 'Someone')
    project_key  = data.get('project_key', '')
    comment_prev = data.get('comment_preview', '')
    new_status   = data.get('new_status', '')

    if notif_type == 'issue.assigned':
        subject = f'[{identifier}] You have been assigned a task'
        body = (
            f'Hi,\n\n'
            f'{actor_name} assigned you to:\n'
            f'  {identifier}: {issue_title}  [{project_key}]\n\n'
            f'— The Momentum Team'
        )
    elif notif_type == 'issue.comment':
        subject = f'[{identifier}] New comment'
        body = (
            f'Hi,\n\n'
            f'{actor_name} commented on {identifier}: {issue_title}\n\n'
            f'"{comment_prev}"\n\n'
            f'— The Momentum Team'
        )
    elif notif_type == 'issue.mentioned':
        subject = f'[{identifier}] You were mentioned'
        body = (
            f'Hi,\n\n'
            f'{actor_name} mentioned you in {identifier}: {issue_title}\n\n'
            f'"{comment_prev}"\n\n'
            f'— The Momentum Team'
        )
    elif notif_type == 'issue.status_changed':
        subject = f'[{identifier}] Status updated to {new_status}'
        body = (
            f'Hi,\n\n'
            f'{identifier}: {issue_title} was moved to {new_status} by {actor_name}.\n\n'
            f'— The Momentum Team'
        )
    else:
        return None

    return subject, body


def _do_fan_out(recipient_ids: list, org_id: str, issue_id, notif_type: str, title: str, data: dict):
    from .models import Notification

    if not recipient_ids:
        return

    push_data = {'type': 'notification.new', 'notif_type': notif_type, 'title': title, 'data': data}

    created = Notification.objects.bulk_create(
        [
            Notification(
                recipient_id=rid,
                organization_id=org_id,
                issue_id=issue_id if issue_id else None,
                type=notif_type,
                title=title,
                data=data,
            )
            for rid in recipient_ids
        ],
        ignore_conflicts=True,
    )

    if len(created) != len(recipient_ids):
        logger.warning(
            'bulk_create skipped %d of %d notification rows '
            '(org=%s issue=%s type=%s) — likely invalid FK in recipient batch',
            len(recipient_ids) - len(created),
            len(recipient_ids),
            org_id,
            issue_id,
            notif_type,
        )

    # WebSocket push — one per recipient (unavoidable, but only one task fires)
    channel_layer = get_channel_layer()
    for rid in recipient_ids:
        try:
            async_to_sync(channel_layer.group_send)(
                f'notifications_{rid}',
                {'type': 'notification.new', 'data': push_data},
            )
        except Exception:
            logger.exception('WS push failed for recipient %s', rid)

    # Dispatch email notifications out-of-band
    for rid in recipient_ids:
        send_notification_email.delay(rid, notif_type, title, data)


@shared_task(
    name='notifications.fan_out_notification',
    autoretry_for=(django.db.OperationalError, kombu.exceptions.OperationalError),
    max_retries=3,
    retry_backoff=True,
    retry_backoff_max=60,
    retry_jitter=True,
)
def fan_out_notification(recipient_ids: list, org_id: str, issue_id, notif_type: str, title: str, data: dict):
    _do_fan_out(recipient_ids, org_id, issue_id, notif_type, title, data)


@shared_task(
    name='notifications.create_and_push_notification',
    autoretry_for=(django.db.OperationalError, kombu.exceptions.OperationalError),
    max_retries=3,
    retry_backoff=True,
    retry_backoff_max=60,
    retry_jitter=True,
)
def create_and_push_notification(recipient_id: str, org_id: str, notif_type: str, title: str, data: dict):
    """Backward-compat wrapper — delegates to fan_out logic."""
    issue_id = data.get('issue_id')
    _do_fan_out([recipient_id], org_id, issue_id, notif_type, title, data)


@shared_task(name='notifications.send_welcome_email', ignore_result=True)
def send_welcome_email(user_id: str, org_name: str, frontend_url: str):
    from django.contrib.auth import get_user_model
    from django.core.mail import send_mail
    from django.conf import settings as django_settings

    User = get_user_model()
    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        return
    if not user.email:
        return

    name = user.full_name or user.email
    subject = f"Welcome to {org_name} on Momentum!"
    plain = (
        f"Hi {name},\n\n"
        f"You're now part of the {org_name} workspace on Momentum.\n\n"
        f"Open the app: {frontend_url}\n\n"
        f"— The Momentum Team"
    )
    html = f"""<!DOCTYPE html>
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
            <h1 style="margin:0 0 8px;font-size:26px;font-weight:700;color:#0f172a;">Welcome aboard, {name}!</h1>
            <p style="margin:0 0 24px;font-size:15px;color:#475569;line-height:1.6;">
              You're now part of the <strong>{org_name}</strong> workspace on Momentum &mdash; your team's home for tasks, projects, and collaboration.
            </p>
            <table cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
              <tr><td style="padding:8px 0;font-size:14px;color:#334155;">&#10003;&nbsp; <strong>Tasks</strong> &mdash; manage your work and track progress</td></tr>
              <tr><td style="padding:8px 0;font-size:14px;color:#334155;">&#10003;&nbsp; <strong>Projects</strong> &mdash; collaborate across initiatives</td></tr>
              <tr><td style="padding:8px 0;font-size:14px;color:#334155;">&#10003;&nbsp; <strong>Views</strong> &mdash; filter and focus your work the way you prefer</td></tr>
            </table>
            <a href="{frontend_url}"
               style="display:inline-block;background:#6366f1;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:14px 28px;border-radius:8px;">
              Open Momentum &rarr;
            </a>
          </td>
        </tr>
        <tr><td style="padding:0 40px;"><hr style="border:none;border-top:1px solid #e2e8f0;margin:0;"></td></tr>
        <tr>
          <td style="padding:20px 40px;font-size:12px;color:#94a3b8;text-align:center;">
            &copy; 2025 Momentum &middot; E2E Networks &middot; You received this because you joined the {org_name} workspace.
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""

    try:
        send_mail(
            subject=subject,
            message=plain,
            html_message=html,
            from_email=getattr(django_settings, 'DEFAULT_FROM_EMAIL', 'noreply@momentum.dev'),
            recipient_list=[user.email],
            fail_silently=False,
        )
    except Exception:
        logger.exception('Welcome email failed for user %s', user_id)


@shared_task(name='notifications.send_notification_email', ignore_result=True)
def send_notification_email(recipient_id: str, notif_type: str, title: str, data: dict):
    from django.contrib.auth import get_user_model
    from django.core.mail import send_mail
    from django.conf import settings as django_settings

    User = get_user_model()
    try:
        user = User.objects.get(pk=recipient_id)
    except User.DoesNotExist:
        return

    if not user.email:
        return

    content = _build_email_content(notif_type, title, data)
    if content is None:
        return

    subject, body = content
    try:
        send_mail(
            subject=subject,
            message=body,
            from_email=getattr(django_settings, 'DEFAULT_FROM_EMAIL', 'noreply@momentum.dev'),
            recipient_list=[user.email],
            fail_silently=False,
        )
    except Exception:
        logger.exception('Email delivery failed for recipient %s type %s', recipient_id, notif_type)
