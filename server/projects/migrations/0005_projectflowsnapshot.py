import uuid
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0004_epic'),
    ]

    operations = [
        migrations.CreateModel(
            name='ProjectFlowSnapshot',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('date', models.DateField()),
                ('state_name', models.CharField(max_length=100)),
                ('count', models.PositiveIntegerField(default=0)),
                ('project', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='flow_snapshots',
                    to='projects.project',
                )),
            ],
            options={
                'db_table': 'projects_projectflowsnapshot',
                'ordering': ['date', 'state_name'],
                'unique_together': {('project', 'date', 'state_name')},
            },
        ),
    ]
