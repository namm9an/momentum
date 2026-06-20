from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('issues', '0016_attachment'),
    ]

    operations = [
        migrations.AlterField(
            model_name='issue',
            name='status',
            field=models.CharField(
                choices=[
                    ('backlog', 'Backlog'),
                    ('todo', 'Todo'),
                    ('in_progress', 'In Progress'),
                    ('in_review', 'In Review'),
                    ('done', 'Done'),
                    ('cancelled', 'Cancelled'),
                ],
                default='backlog',
                max_length=20,
            ),
        ),
    ]
