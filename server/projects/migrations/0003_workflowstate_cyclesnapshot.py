import uuid
import django.db.models.deletion
from django.db import migrations, models


DEFAULT_STATES = [
    ('Backlog',      '#6b7280', 'backlog',    0),
    ('Todo',         '#9ca3af', 'unstarted',  1),
    ('In Progress',  '#f59e0b', 'started',    2),
    ('In Review',    '#3b82f6', 'started',    3),
    ('Done',         '#10b981', 'completed',  4),
    ('Cancelled',    '#ef4444', 'cancelled',  5),
]

STATUS_TO_STATE_NAME = {
    'backlog':     'Backlog',
    'todo':        'Todo',
    'in_progress': 'In Progress',
    'in_review':   'In Review',
    'done':        'Done',
    'cancelled':   'Cancelled',
}


def create_default_states(apps, schema_editor):
    Project = apps.get_model('projects', 'Project')
    WorkflowState = apps.get_model('projects', 'WorkflowState')
    for project in Project.objects.all():
        for name, color, state_type, position in DEFAULT_STATES:
            WorkflowState.objects.get_or_create(
                project=project,
                name=name,
                defaults={
                    'id': uuid.uuid4(),
                    'color': color,
                    'type': state_type,
                    'position': position,
                },
            )


def reverse_default_states(apps, schema_editor):
    WorkflowState = apps.get_model('projects', 'WorkflowState')
    WorkflowState.objects.filter(name__in=[s[0] for s in DEFAULT_STATES]).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0002_add_cycle'),
    ]

    operations = [
        migrations.CreateModel(
            name='WorkflowState',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('name', models.CharField(max_length=50)),
                ('color', models.CharField(default='#6366f1', max_length=7)),
                ('type', models.CharField(
                    choices=[
                        ('backlog', 'Backlog'),
                        ('unstarted', 'Unstarted'),
                        ('started', 'Started'),
                        ('completed', 'Completed'),
                        ('cancelled', 'Cancelled'),
                    ],
                    default='unstarted',
                    max_length=20,
                )),
                ('position', models.PositiveSmallIntegerField(default=0)),
                ('project', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='workflow_states',
                    to='projects.project',
                )),
            ],
            options={
                'db_table': 'projects_workflowstate',
                'ordering': ['position'],
                'unique_together': {('project', 'name')},
            },
        ),
        migrations.CreateModel(
            name='CycleSnapshot',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('date', models.DateField()),
                ('total_points', models.PositiveIntegerField(default=0)),
                ('completed_points', models.PositiveIntegerField(default=0)),
                ('total_issues', models.PositiveIntegerField(default=0)),
                ('completed_issues', models.PositiveIntegerField(default=0)),
                ('cycle', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='snapshots',
                    to='projects.cycle',
                )),
            ],
            options={
                'db_table': 'projects_cyclesnapshot',
                'ordering': ['date'],
                'unique_together': {('cycle', 'date')},
            },
        ),
        migrations.RunPython(create_default_states, reverse_default_states),
    ]
