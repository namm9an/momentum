"""
Seed 3 triage test scenarios to verify the 3-state model:

  State A — Assigned:       assignee_id=UUID,  is_triage=False
  State B — Unassigned:     assignee_id=null,  is_triage=False
  State C — Incoming:       assignee_id=null,  is_triage=True

Run:
  python manage.py seed_triage_test
  python manage.py seed_triage_test --wipe   # delete previously seeded tasks first
"""

from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from django.db import transaction

from projects.models import Project
from issues.models import Issue
from issues.services import IssueService

User = get_user_model()

SEED_TAG = '[TRIAGE-TEST]'


class Command(BaseCommand):
    help = 'Seed triage test scenarios (3 states)'

    def add_arguments(self, parser):
        parser.add_argument('--wipe', action='store_true', help='Delete previously seeded tasks first')

    def handle(self, *args, **options):
        if options['wipe']:
            deleted, _ = Issue.objects.filter(title__startswith=SEED_TAG).delete()
            self.stdout.write(self.style.WARNING(f'Wiped {deleted} previously seeded tasks'))

        project = Project.objects.filter(key='TS').first()
        if not project:
            self.stdout.write(self.style.ERROR('Project TS not found — run seed_demo first'))
            return

        # Use Naman as creator (the you), Himank as assignee for State A
        creator  = User.objects.filter(email='naman.moudgill@e2enetworks.com').first()
        assignee = User.objects.filter(email='himank.saini@e2enetworks.com').first()

        if not creator:
            creator = User.objects.first()
        if not assignee:
            assignee = User.objects.exclude(id=creator.id).first()

        with transaction.atomic():

            # ── State A: Assigned ─────────────────────────────────────────────
            # assignee_id set → is_triage=False
            # Expected: appears on board in Himank's lane, NOT in triage
            issue_a = IssueService.create_issue(
                project=project,
                creator=creator,
                title=f'{SEED_TAG} State A — Assigned to {assignee.full_name or assignee.email}',
                status=Issue.Status.TODO,
                priority=Issue.Priority.MEDIUM,
                assignee_id=assignee.id,
                is_triage=False,
                epic_id=None,
            )
            self.stdout.write(self.style.SUCCESS(
                f'[State A] {issue_a.identifier} | assignee={assignee.email} | is_triage={issue_a.is_triage}'
            ))
            self.stdout.write('  → Board: appears in member lane | Triage: absent | My Tasks: visible to assignee')

            # ── State B: Unassigned ───────────────────────────────────────────
            # assignee_id=None, is_triage=False
            # Expected: board Unassigned lane + in Triage, NOT in any member lane
            issue_b = IssueService.create_issue(
                project=project,
                creator=creator,
                title=f'{SEED_TAG} State B — Unassigned (team work, no individual owner)',
                status=Issue.Status.TODO,
                priority=Issue.Priority.HIGH,
                assignee_id=None,
                is_triage=False,
                epic_id=None,
            )
            self.stdout.write(self.style.SUCCESS(
                f'[State B] {issue_b.identifier} | assignee=None | is_triage={issue_b.is_triage}'
            ))
            self.stdout.write('  → Board: Unassigned lane | Triage: visible (needs owner) | My Tasks: absent')

            # ── State C: Incoming ─────────────────────────────────────────────
            # assignee_id absent, is_triage=True
            # Expected: triage only, never on board, never in My Tasks
            issue_c = IssueService.create_issue(
                project=project,
                creator=creator,
                title=f'{SEED_TAG} State C — Incoming (no ownership decision yet)',
                status=Issue.Status.TODO,
                priority=Issue.Priority.NONE,
                is_triage=True,
                epic_id=None,
            )
            self.stdout.write(self.style.SUCCESS(
                f'[State C] {issue_c.identifier} | assignee=None | is_triage={issue_c.is_triage}'
            ))
            self.stdout.write('  → Board: absent | Triage: visible (Incoming) | My Tasks: absent')

        self.stdout.write('')
        self.stdout.write(self.style.MIGRATE_HEADING('── Edge cases to verify manually ──────────────────'))
        self.stdout.write(f'  1. Open {issue_c.identifier} from Triage → assign a member → should disappear from Triage, appear on board')
        self.stdout.write(f'  2. Open {issue_c.identifier} from Triage → click Unassigned → should stay in Triage (State B), appear in board Unassigned lane')
        self.stdout.write(f'  3. Open {issue_a.identifier} on board → remove assignee → should move to Unassigned lane + appear in Triage')
        self.stdout.write(f'  4. Drag {issue_b.identifier} onto a member lane → should leave Triage, appear in that member\'s lane')
        self.stdout.write(f'  5. Edit title/priority/label on {issue_c.identifier} → is_triage must stay True (metadata edit is state-neutral)')
        self.stdout.write('')
        self.stdout.write(self.style.SUCCESS('Done. Open http://localhost:3100/app/triage to see States B and C.'))
        self.stdout.write(self.style.SUCCESS(f'Board: http://localhost:3100/app/projects/TS/board'))
