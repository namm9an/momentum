from datetime import date, timedelta

from django.db.models import Count, Prefetch, Q
from django.db.models.functions import TruncDate, TruncWeek

from issues.models import Activity, Issue
from issues.serializers import ActivitySerializer
from projects.models import Cycle, Epic, Project


class DashboardService:

    @staticmethod
    def get_team_health(org, project=None, user=None):
        """
        Returns one row per project containing active-cycle sprint metrics and
        the nearest upcoming milestone, resolved in ≤4 DB queries total regardless
        of project count.

        Query budget:
          1. Project list + prefetch_related (active cycles + upcoming epics)
          2. Aggregate issue counts per cycle (single query over all cycle IDs)
          3. Aggregate issue counts per epic  (single query over all epic IDs)
          [4. get_stats() base_qs queries — separate]
        """
        today = date.today()

        # Only prefetch cycles that fall within today's window (truly active)
        active_cycle_qs = Cycle.objects.filter(
            start_date__lte=today,
            end_date__gte=today,
        )
        # Only prefetch upcoming, undone epics — ordered nearest-first
        upcoming_epic_qs = Epic.objects.filter(
            status__in=['backlog', 'in_progress'],
            target_date__isnull=False,
        ).order_by('target_date')

        projects_qs = Project.objects.filter(organization=org)
        if project:
            projects_qs = projects_qs.filter(pk=project.pk)
        elif user:
            projects_qs = projects_qs.filter(members__user=user)

        projects_qs = projects_qs.prefetch_related(
            Prefetch('cycles', queryset=active_cycle_qs, to_attr='active_cycles'),
            Prefetch('epics', queryset=upcoming_epic_qs, to_attr='upcoming_epics'),
        )

        projects = list(projects_qs)

        # ── Single bulk aggregate for active-cycle issue counts ───────────────
        cycle_ids = [c.id for p in projects for c in p.active_cycles]
        cycle_counts: dict[str, dict[str, int]] = {}
        if cycle_ids:
            cycle_issue_qs = Issue.objects.filter(cycle_id__in=cycle_ids)
            # Personal view (user, no project) → count only the user's own issues,
            # so "Active Sprints" reflects *my* sprint load, not the whole team's.
            if user:
                cycle_issue_qs = cycle_issue_qs.filter(assignee=user)
            for row in (
                cycle_issue_qs
                .values('cycle_id', 'status')
                .annotate(n=Count('id'))
            ):
                cid = str(row['cycle_id'])
                cycle_counts.setdefault(cid, {})[row['status']] = row['n']

        # ── Single bulk aggregate for nearest-epic progress ───────────────────
        # Only aggregate the first (nearest) epic per project to keep this lean.
        nearest_epic_ids = [p.upcoming_epics[0].id for p in projects if p.upcoming_epics]
        epic_progress: dict[str, int] = {}
        if nearest_epic_ids:
            epic_issue_qs = Issue.objects.filter(epic_id__in=nearest_epic_ids)
            # Personal view → milestone progress is *my* progress on it.
            if user:
                epic_issue_qs = epic_issue_qs.filter(assignee=user)
            for row in (
                epic_issue_qs
                .values('epic_id')
                .annotate(
                    total=Count('id'),
                    done=Count('id', filter=Q(status__in=['done', 'cancelled'])),
                )
            ):
                eid = str(row['epic_id'])
                total = row['total']
                done_count = row['done']
                epic_progress[eid] = round(done_count / total * 100) if total else 0

        # ── Build one output row per project ─────────────────────────────────
        result = []
        for p in projects:
            active_cycle = p.active_cycles[0] if p.active_cycles else None
            counts = cycle_counts.get(str(active_cycle.id), {}) if active_cycle else {}
            total_issues = sum(counts.values())
            done_issues = counts.get('done', 0) + counts.get('cancelled', 0)
            in_progress_issues = counts.get('in_progress', 0)

            next_epic = p.upcoming_epics[0] if p.upcoming_epics else None

            result.append({
                'project_id':    str(p.id),
                'project_key':   p.key,
                'project_name':  p.name,
                'project_color': p.color,
                # Active sprint fields — all None when no active cycle exists
                'cycle_id':    str(active_cycle.id) if active_cycle else None,
                'cycle_name':  active_cycle.name if active_cycle else None,
                'start_date':  active_cycle.start_date.isoformat() if active_cycle else None,
                'end_date':    active_cycle.end_date.isoformat() if active_cycle else None,
                'total_issues':       total_issues,
                'done_issues':        done_issues,
                'in_progress_issues': in_progress_issues,
                # Nearest upcoming milestone — all None when no qualifying epic exists
                'next_milestone_id':       str(next_epic.id) if next_epic else None,
                'next_milestone_name':     next_epic.name if next_epic else None,
                'next_milestone_date':     next_epic.target_date.isoformat() if next_epic else None,
                'next_milestone_progress': epic_progress.get(str(next_epic.id)) if next_epic else None,
            })

        return result

    @staticmethod
    def get_team_members(org, project=None, user=None):
        """
        People to surface on the Team card.

          • project set  → members of that project
          • user set     → distinct members across the projects the user belongs
                           to (i.e. *your* teammates) — NOT the whole org
          • neither      → every project member in the org
        """
        from users.models import User

        if project:
            qs = User.objects.filter(project_memberships__project=project)
        elif user:
            qs = User.objects.filter(project_memberships__project__members__user=user)
        else:
            qs = User.objects.filter(project_memberships__project__organization=org)

        qs = qs.distinct().order_by('full_name', 'email')
        return [
            {'name': u.full_name, 'email': u.email, 'avatar_url': u.avatar_url}
            for u in qs
        ]

    @staticmethod
    def get_stats(org, project=None, user=None):
        base_qs = Issue.objects.filter(project__organization=org)
        if project:
            base_qs = base_qs.filter(project=project)
        elif user:
            base_qs = base_qs.filter(assignee=user)

        counts_by_status = {
            row['status']: row['count']
            for row in base_qs.values('status').annotate(count=Count('id'))
        }

        counts_by_priority = {
            row['priority']: row['count']
            for row in base_qs.values('priority').annotate(count=Count('id'))
        }

        open_statuses = [
            Issue.Status.BACKLOG,
            Issue.Status.TODO,
            Issue.Status.IN_PROGRESS,
        ]
        open_issues = base_qs.filter(status__in=open_statuses).count()

        today = date.today()
        overdue_count = base_qs.filter(
            due_date__lt=today,
            status__in=open_statuses,
        ).count()

        activity_qs = (
            Activity.objects
            .filter(issue__project__organization=org)
            .select_related('actor', 'issue')
            .order_by('-created_at')
        )
        if project:
            activity_qs = activity_qs.filter(issue__project=project)
        elif user:
            activity_qs = activity_qs.filter(issue__assignee=user)

        recent_activity = ActivitySerializer(activity_qs[:5], many=True).data

        # Issues created per day — last 7 days
        seven_days_ago = today - timedelta(days=6)
        created_by_day = {
            row['day'].strftime('%a'): row['n']
            for row in (
                base_qs
                .filter(created_at__date__gte=seven_days_ago)
                .annotate(day=TruncDate('created_at'))
                .values('day')
                .annotate(n=Count('id'))
            )
        }
        day_labels = [(seven_days_ago + timedelta(days=i)).strftime('%a') for i in range(7)]
        daily_created = [{'day': d, 'count': created_by_day.get(d, 0)} for d in day_labels]

        # Closed issues per week — last 8 weeks, split into done / stopped
        eight_weeks_ago = today - timedelta(weeks=8)
        base_velocity_qs = Issue.objects.filter(
            project__organization=org,
            status__in=['done', 'cancelled'],
            updated_at__date__gte=eight_weeks_ago,
        )
        if project:
            base_velocity_qs = base_velocity_qs.filter(project=project)
        elif user:
            base_velocity_qs = base_velocity_qs.filter(assignee=user)
        velocity_raw: dict[tuple, dict[str, int]] = {}
        for row in (
            base_velocity_qs
            .annotate(week=TruncWeek('updated_at'))
            .values('week', 'status')
            .annotate(n=Count('id'))
        ):
            key = row['week']
            velocity_raw.setdefault(key, {})[row['status']] = row['n']

        weekly_velocity = []
        from datetime import datetime
        for i in range(8):
            week_start = eight_weeks_ago + timedelta(weeks=i)
            week_mon = week_start - timedelta(days=week_start.weekday())
            label = week_mon.strftime('%b %d')
            week_mon_dt = datetime.combine(week_mon, datetime.min.time())
            counts = velocity_raw.get(week_mon_dt, {})
            weekly_velocity.append({
                'week':    label,
                'done':    counts.get('done', 0),
                'stopped': counts.get('cancelled', 0),
            })

        return {
            'issue_counts_by_status':   counts_by_status,
            'issue_counts_by_priority': counts_by_priority,
            'open_issues':              open_issues,
            'overdue_count':            overdue_count,
            'recent_activity':          recent_activity,
            'team_health':              DashboardService.get_team_health(org, project, user),
            'team_members':             DashboardService.get_team_members(org, project, user),
            'daily_created':            daily_created,
            'weekly_velocity':          weekly_velocity,
        }
