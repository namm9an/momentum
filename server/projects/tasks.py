from datetime import timedelta

from celery import shared_task
from django.db import models, transaction
from django.db.models import Q, Sum
from django.utils import timezone


@shared_task
def auto_advance_sprints():
    """
    Runs daily. For every cycle whose end_date has passed (effectively ended):
    1. Move all non-done/non-cancelled issues to the next upcoming cycle
       (auto-creates one with the same duration if none exists).
    """
    from .models import Cycle
    from issues.models import Issue

    today = timezone.now().date()

    # Cycles that were active (start <= yesterday, end < today) — just ended
    ended = list(
        Cycle.objects.filter(
            start_date__lt=today,
            end_date__lt=today,
        )
        .exclude(issues=None)  # skip empty cycles to reduce noise
        .select_related('project')
        .distinct()
    )

    # Only process each project once — pick the most-recently-ended cycle
    seen_projects: set = set()
    for cycle in sorted(ended, key=lambda c: c.end_date, reverse=True):
        if cycle.project_id in seen_projects:
            continue
        seen_projects.add(cycle.project_id)

        incomplete = Issue.objects.filter(cycle=cycle).exclude(status__in=['done', 'cancelled'])
        if not incomplete.exists():
            continue

        with transaction.atomic():
            duration_days = (cycle.end_date - cycle.start_date).days

            # Next upcoming cycle (start_date >= today)
            next_cycle = (
                Cycle.objects.filter(
                    project=cycle.project,
                    start_date__gte=today,
                )
                .order_by('start_date')
                .first()
            )

            if not next_cycle:
                next_cycle = Cycle.objects.create(
                    project=cycle.project,
                    name=_next_sprint_name(cycle),
                    start_date=today,
                    end_date=today + timedelta(days=duration_days),
                )

            incomplete.update(cycle=next_cycle)


@shared_task
def snapshot_active_cycles():
    """Runs daily at 23:55. Records burndown data for all active cycles."""
    from .models import Cycle, CycleSnapshot
    from issues.models import Issue

    today = timezone.now().date()
    active_cycles = list(
        Cycle.objects.filter(start_date__lte=today, end_date__gte=today).select_related('project')
    )

    for cycle in active_cycles:
        issues = Issue.objects.filter(cycle=cycle)
        total = issues.count()
        total_pts = issues.aggregate(s=models.Sum('estimate'))['s'] or 0

        completed_filter = (
            Q(workflow_state__type__in=['completed', 'cancelled'])
            | Q(workflow_state__isnull=True, status__in=['done', 'cancelled'])
        )
        completed = issues.filter(completed_filter).count()
        completed_pts = issues.filter(completed_filter).aggregate(s=Sum('estimate'))['s'] or 0

        CycleSnapshot.objects.update_or_create(
            cycle=cycle,
            date=today,
            defaults={
                'total_issues': total,
                'completed_issues': completed,
                'total_points': total_pts,
                'completed_points': completed_pts,
            },
        )


@shared_task
def snapshot_project_flow():
    """Runs daily at 23:50. Records per-state issue counts for all projects (CFD data)."""
    from django.utils import timezone
    from issues.models import Issue
    from .models import Project, ProjectFlowSnapshot

    today = timezone.now().date()

    for project in Project.objects.all():
        states = project.workflow_states.all()
        for state in states:
            count = Issue.objects.filter(
                project=project,
                workflow_state=state,
            ).count()
            ProjectFlowSnapshot.objects.update_or_create(
                project=project,
                date=today,
                state_name=state.name,
                defaults={'count': count},
            )


def _next_sprint_name(ended_cycle) -> str:
    import re
    match = re.search(r'(\d+)\s*$', ended_cycle.name)
    if match:
        num = int(match.group(1)) + 1
        return re.sub(r'\d+\s*$', str(num), ended_cycle.name).strip()
    return f'{ended_cycle.name} 2'
