from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ('projects', '0005_projectflowsnapshot'),
    ]
    operations = [
        migrations.AddField(
            model_name='project',
            name='start_date',
            field=models.DateField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='project',
            name='target_date',
            field=models.DateField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='project',
            name='status',
            field=models.CharField(
                choices=[('planning', 'Planning'), ('active', 'Active'), ('completed', 'Completed')],
                default='active',
                max_length=20,
            ),
        ),
    ]
