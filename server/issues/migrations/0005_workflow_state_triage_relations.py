import uuid
import django.db.models.deletion
from django.db import migrations, models


STATUS_TO_STATE_NAME = {
    'backlog':     'Backlog',
    'todo':        'Todo',
    'in_progress': 'In Progress',
    'in_review':   'In Review',
    'done':        'Done',
    'cancelled':   'Cancelled',
}


def populate_workflow_state(apps, schema_editor):
    """Set workflow_state_id on every existing issue based on its status field."""
    Issue = apps.get_model('issues', 'Issue')
    WorkflowState = apps.get_model('projects', 'WorkflowState')

    for issue in Issue.objects.select_related('project').all():
        state_name = STATUS_TO_STATE_NAME.get(issue.status, 'Backlog')
        state = WorkflowState.objects.filter(
            project=issue.project, name=state_name
        ).first()
        if state is None:
            state = WorkflowState.objects.filter(
                project=issue.project
            ).order_by('position').first()
        if state:
            issue.workflow_state = state
            issue.save(update_fields=['workflow_state'])


def reverse_populate(apps, schema_editor):
    Issue = apps.get_model('issues', 'Issue')
    Issue.objects.update(workflow_state=None)


class Migration(migrations.Migration):

    dependencies = [
        ('issues', '0004_add_parent_fk'),
        ('projects', '0003_workflowstate_cyclesnapshot'),
    ]

    operations = [
        migrations.AddField(
            model_name='issue',
            name='workflow_state',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='issues',
                to='projects.workflowstate',
            ),
        ),
        migrations.AddField(
            model_name='issue',
            name='is_triage',
            field=models.BooleanField(default=False),
        ),
        migrations.CreateModel(
            name='IssueRelation',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('relation_type', models.CharField(
                    choices=[
                        ('blocks', 'Blocks'),
                        ('blocked_by', 'Blocked by'),
                        ('duplicates', 'Duplicates'),
                        ('relates_to', 'Relates to'),
                    ],
                    max_length=20,
                )),
                ('source', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='outgoing_relations',
                    to='issues.issue',
                )),
                ('target', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='incoming_relations',
                    to='issues.issue',
                )),
            ],
            options={
                'db_table': 'issues_issuerelation',
                'unique_together': {('source', 'target', 'relation_type')},
            },
        ),
        migrations.RunPython(populate_workflow_state, reverse_populate),
    ]
