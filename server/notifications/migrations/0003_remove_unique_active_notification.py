from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('notifications', '0002_notification_threaded'),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name='notification',
            name='unique_active_notification_per_issue',
        ),
    ]
