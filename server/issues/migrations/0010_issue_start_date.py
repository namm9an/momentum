from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('issues', '0009_alter_savedview_id_alter_timelog_id'),
    ]

    operations = [
        migrations.AddField(
            model_name='issue',
            name='start_date',
            field=models.DateField(null=True, blank=True),
        ),
    ]
