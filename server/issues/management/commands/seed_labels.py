from django.core.management.base import BaseCommand
from organizations.models import Organization
from issues.models import Label

LABELS = [
    ('Existing Feature Bugs',  '#ef4444'),
    ('Tickets',                '#3b82f6'),
    ('New Release Features',   '#10b981'),
    ('Existing UI Improvement','#8b5cf6'),
    ('Infra Issues',           '#f59e0b'),
    ('Ops Dependent',          '#ec4899'),
    ('Sentry Issue',           '#6366f1'),
    ('Feature Improvement',    '#14b8a6'),
    ('Billing',                '#f97316'),
    ('Documentation update',   '#64748b'),
    ('New Documentation',      '#0ea5e9'),
]


class Command(BaseCommand):
    help = 'Seed the 11 standard labels for all (or a specific) organization'

    def add_arguments(self, parser):
        parser.add_argument('--org', dest='org_slug', default=None,
                            help='Slug of a specific org to seed (default: all orgs)')

    def handle(self, *args, **options):
        slug = options.get('org_slug')
        orgs = Organization.objects.filter(slug=slug) if slug else Organization.objects.all()

        if not orgs.exists():
            self.stderr.write(self.style.ERROR(f'No organizations found (slug={slug!r})'))
            return

        for org in orgs:
            created_count = 0
            for name, color in LABELS:
                _, created = Label.objects.get_or_create(
                    organization=org,
                    name=name,
                    defaults={'color': color},
                )
                if created:
                    created_count += 1
            self.stdout.write(
                self.style.SUCCESS(
                    f'[{org.slug}] {created_count} new labels created, '
                    f'{len(LABELS) - created_count} already existed'
                )
            )
