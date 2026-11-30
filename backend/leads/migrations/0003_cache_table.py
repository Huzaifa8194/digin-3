"""Creates the database cache table when the database cache is in use (Vercel).

On cPanel the cache lives in files, so this does nothing there.
"""
from django.core.management import call_command
from django.db import migrations


def create_cache_table(apps, schema_editor):
    call_command("createcachetable", database=schema_editor.connection.alias, verbosity=0)


class Migration(migrations.Migration):
    dependencies = [("leads", "0002_partner_applications")]

    operations = [migrations.RunPython(create_cache_table, migrations.RunPython.noop)]
