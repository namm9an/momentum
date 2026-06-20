from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('issues', '0014_starredview'),
    ]

    operations = [
        migrations.RunSQL(
            "UPDATE issues_issue SET status = 'in_progress' WHERE status = 'in_review';",
            reverse_sql="",
        ),
        migrations.AlterField(
            model_name='issue',
            name='status',
            field=models.CharField(
                choices=[
                    ('backlog', 'Backlog'),
                    ('todo', 'Todo'),
                    ('in_progress', 'In Progress'),
                    ('done', 'Done'),
                    ('cancelled', 'Cancelled'),
                ],
                default='backlog',
                max_length=20,
            ),
        ),
    ]
