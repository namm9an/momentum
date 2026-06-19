import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('issues', '0005_workflow_state_triage_relations'),
        ('projects', '0004_epic'),
    ]

    operations = [
        migrations.AddField(
            model_name='issue',
            name='epic',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='issues',
                to='projects.epic',
            ),
        ),
    ]
