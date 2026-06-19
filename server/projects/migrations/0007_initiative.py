from django.db import migrations, models
import django.db.models.deletion
import uuid


class Migration(migrations.Migration):
    dependencies = [
        ('projects', '0006_project_dates_status'),
        ('organizations', '0002_pending_invite'),
    ]
    operations = [
        migrations.CreateModel(
            name='Initiative',
            fields=[
                ('id', models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('name', models.CharField(max_length=200)),
                ('description', models.TextField(blank=True)),
                ('start_date', models.DateField(blank=True, null=True)),
                ('end_date', models.DateField(blank=True, null=True)),
                ('status', models.CharField(
                    choices=[('planning', 'Planning'), ('active', 'Active'), ('completed', 'Completed')],
                    default='planning',
                    max_length=20,
                )),
                ('color', models.CharField(default='#6366F1', max_length=7)),
                ('organization', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='initiatives',
                    to='organizations.organization',
                )),
            ],
            options={'db_table': 'projects_initiative', 'ordering': ['start_date', 'name']},
        ),
        migrations.AddField(
            model_name='epic',
            name='initiative',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='epics',
                to='projects.initiative',
            ),
        ),
    ]
