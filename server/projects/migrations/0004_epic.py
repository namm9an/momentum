import uuid
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0003_workflowstate_cyclesnapshot'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='Epic',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('name', models.CharField(max_length=255)),
                ('description', models.TextField(blank=True)),
                ('status', models.CharField(
                    choices=[
                        ('backlog', 'Backlog'),
                        ('in_progress', 'In Progress'),
                        ('done', 'Done'),
                        ('cancelled', 'Cancelled'),
                    ],
                    default='backlog',
                    max_length=20,
                )),
                ('color', models.CharField(default='#6366F1', max_length=7)),
                ('target_date', models.DateField(blank=True, null=True)),
                ('owner', models.ForeignKey(
                    blank=True,
                    null=True,
                    on_delete=django.db.models.deletion.SET_NULL,
                    related_name='owned_epics',
                    to=settings.AUTH_USER_MODEL,
                )),
                ('project', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='epics',
                    to='projects.project',
                )),
            ],
            options={
                'db_table': 'projects_epic',
                'ordering': ['created_at'],
            },
        ),
    ]
