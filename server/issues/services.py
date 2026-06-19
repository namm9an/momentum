import re

from django.db import transaction
from django.db.models import F

from core.fractional_index import generate_end_position
from projects.models import Project
from .models import Activity, Issue, IssueSubscription
from .tasks import broadcast_board_update
from notifications.tasks import fan_out_notification


def _subscribe(issue: Issue, user) -> None:
    IssueSubscription.objects.get_or_create(issue=issue, user=user)


class IssueService:

    @staticmethod
    def _next_position(project: Project, status: str, workflow_state_id=None) -> str:
        """Return a fractional index position after the last issue in the given status column."""
        if workflow_state_id is not None:
            qs = Issue.objects.filter(project=project, workflow_state_id=workflow_state_id)
        else:
            qs = Issue.objects.filter(project=project, status=status)
        last = (
            qs
            .order_by('position')
            .values_list('position', flat=True)
            .last()
        )
        return generate_end_position(last)

    @staticmethod
    def _next_identifier(project: Project) -> str:
        """Generate next identifier by taking the MAX numeric suffix across all issues."""
        from django.db.models.expressions import RawSQL
        from django.db.models import Max
        result = (
            Issue.objects.filter(project=project)
            .aggregate(max_num=Max(RawSQL(
                "CAST(SPLIT_PART(identifier, '-', 2) AS INTEGER)",
                []
            )))
        )
        number = (result['max_num'] or 0) + 1
        return f'{project.key}-{number}'

    @staticmethod
    @transaction.atomic
    def create_issue(*, project: Project, creator, **data) -> Issue:
        # Lock the project row for the duration of this transaction to serialize
        # concurrent issue creation — prevents _next_identifier and _next_position
        # from reading stale data under PostgreSQL's READ COMMITTED isolation.
        project = Project.objects.select_for_update().get(pk=project.pk)
        identifier = IssueService._next_identifier(project)

        # When a workflow_state_id is supplied, derive the canonical status from
        # the state's type so the two fields are always in sync.
        workflow_state_id = data.get('workflow_state_id')
        if workflow_state_id is not None:
            from projects.models import WorkflowState
            try:
                state = WorkflowState.objects.get(pk=workflow_state_id, project=project)
                data['status'] = IssueService._STATE_TYPE_TO_STATUS.get(state.type, Issue.Status.BACKLOG)
            except WorkflowState.DoesNotExist:
                pass

        status = data.get('status', Issue.Status.BACKLOG)
        if 'position' not in data:
            data['position'] = IssueService._next_position(
                project, status, workflow_state_id=data.get('workflow_state_id')
            )

        # Auto-assign to the currently active sprint (dates-based) if not explicitly set
        if 'cycle_id' not in data or data.get('cycle_id') is None:
            from projects.models import Cycle
            from django.utils import timezone
            today = timezone.now().date()
            active_cycle = Cycle.objects.filter(
                project=project,
                start_date__lte=today,
                end_date__gte=today,
            ).first()
            if active_cycle:
                data['cycle_id'] = active_cycle.id

        issue = Issue(
            project=project,
            creator=creator,
            identifier=identifier,
            **data,
        )
        issue._skip_activity = True
        issue.save()
        Activity.objects.create(
            issue=issue,
            actor=creator,
            verb=Activity.CREATED,
            data={'identifier': identifier, 'title': issue.title},
        )
        _subscribe(issue, creator)
        if issue.assignee_id and issue.assignee_id != creator.id:
            _subscribe(issue, issue.assignee)
        Project.objects.filter(pk=project.pk).update(issue_count=F('issue_count') + 1)

        _project_key = project.key
        _issue_id = str(issue.id)
        _identifier = issue.identifier
        _actor_id = str(creator.id)
        _org_id = str(project.organization_id)
        _title_str = issue.title
        _creator_name = creator.full_name or creator.email
        transaction.on_commit(lambda: broadcast_board_update(
            _project_key, 'issue.created',
            {'issue_id': _issue_id, 'identifier': _identifier, 'actor_id': _actor_id},
        ))
        if issue.assignee_id and issue.assignee_id != creator.id:
            _assignee_id = str(issue.assignee_id)
            transaction.on_commit(lambda: fan_out_notification.delay(
                recipient_ids=[_assignee_id],
                org_id=_org_id,
                issue_id=_issue_id,
                notif_type='issue.assigned',
                title=f'{_creator_name} assigned {_identifier} to you',
                data={'issue_id': _issue_id, 'identifier': _identifier, 'title': _title_str},
            ))
        return issue

    @staticmethod
    @transaction.atomic
    def update_issue(*, issue: Issue, actor, **data) -> Issue:
        # When workflow_state_id is being changed, derive the canonical status
        # from the new state's type so the two fields never drift apart.
        if 'workflow_state_id' in data and data['workflow_state_id'] is not None:
            from projects.models import WorkflowState
            try:
                state = WorkflowState.objects.get(pk=data['workflow_state_id'], project=issue.project)
                data['status'] = IssueService._STATE_TYPE_TO_STATUS.get(state.type, issue.status)
            except WorkflowState.DoesNotExist:
                pass

        changed = {}
        old_assignee_id = issue.assignee_id
        for field, value in data.items():
            old = getattr(issue, field, None)
            if old != value:
                changed[field] = {'from': str(old), 'to': str(value)}
            setattr(issue, field, value)

        # Invariants 3, 4, 5, 8: any assignee_id update clears is_triage.
        # Only IssueViewSet.create() may write is_triage=True; updates never recreate Incoming.
        if 'assignee_id' in data and issue.is_triage:
            changed['is_triage'] = {'from': 'True', 'to': 'False'}
            issue.is_triage = False

        issue._skip_activity = True
        save_fields = list(data.keys()) + ['updated_at']
        if 'is_triage' in changed and 'is_triage' not in data:
            save_fields.append('is_triage')
        issue.save(update_fields=save_fields)

        for field, diff in changed.items():
            Activity.objects.create(
                issue=issue,
                actor=actor,
                verb=Activity.UPDATED,
                data={'field': field, 'from': diff['from'], 'to': diff['to']},
            )

        new_assignee_id = issue.assignee_id
        _org_id = str(issue.project.organization_id)
        _issue_id = str(issue.id)
        _identifier = issue.identifier
        _base_data = {
            'issue_id': _issue_id,
            'identifier': _identifier,
            'issue_title': issue.title,
            'project_key': issue.project.key,
            'actor_id': str(actor.id),
            'actor_name': actor.full_name or actor.email,
        }

        if 'assignee_id' in changed:
            from django.contrib.auth import get_user_model
            User = get_user_model()

            if new_assignee_id and new_assignee_id != old_assignee_id:
                try:
                    new_assignee = User.objects.get(pk=new_assignee_id)
                    _subscribe(issue, new_assignee)
                    if new_assignee != actor:
                        _rid = str(new_assignee_id)
                        transaction.on_commit(lambda rid=_rid: fan_out_notification.delay(
                            [rid], _org_id, _issue_id, 'issue.assigned',
                            f'{_base_data["actor_name"]} assigned {_identifier} to you',
                            {**_base_data},
                        ))
                except User.DoesNotExist:
                    pass

            if old_assignee_id and old_assignee_id != new_assignee_id:
                try:
                    old_assignee = User.objects.get(pk=old_assignee_id)
                    if old_assignee != actor:
                        _rid = str(old_assignee_id)
                        transaction.on_commit(lambda rid=_rid: fan_out_notification.delay(
                            [rid], _org_id, _issue_id, 'issue.unassigned',
                            f'You were unassigned from {_identifier}',
                            {**_base_data},
                        ))
                except User.DoesNotExist:
                    pass

        if 'status' in changed or 'workflow_state_id' in changed:
            _new_status = issue.status
            _status_label = dict(Issue.Status.choices).get(_new_status, _new_status)
            _sub_ids = [
                str(uid) for uid in
                IssueSubscription.objects.filter(issue=issue)
                .exclude(user=actor)
                .values_list('user_id', flat=True)
            ]
            if _sub_ids:
                _payload = {**_base_data, 'new_status': _new_status, 'status_label': _status_label}
                transaction.on_commit(lambda ids=_sub_ids, p=_payload: fan_out_notification.delay(
                    ids, _org_id, _issue_id, 'issue.status_changed',
                    f'{_identifier} → {_status_label}', p,
                ))

        if 'priority' in changed:
            _new_priority = issue.priority
            _sub_ids = [
                str(uid) for uid in
                IssueSubscription.objects.filter(issue=issue)
                .exclude(user=actor)
                .values_list('user_id', flat=True)
            ]
            if _sub_ids:
                _payload = {**_base_data, 'new_priority': _new_priority}
                transaction.on_commit(lambda ids=_sub_ids, p=_payload: fan_out_notification.delay(
                    ids, _org_id, _issue_id, 'issue.priority_changed',
                    f'{_identifier} priority → {_new_priority}', p,
                ))

        if changed:
            _project_key = issue.project.key
            _actor_id = str(actor.id)
            transaction.on_commit(lambda: broadcast_board_update(
                _project_key, 'issue.updated',
                {'identifier': _identifier, 'actor_id': _actor_id, 'changed': list(changed.keys())},
            ))

        return issue

    @staticmethod
    @transaction.atomic
    def bulk_move_to_next_sprint(*, identifiers: list, actor, org) -> tuple[list, list]:
        """
        Assign issues to the next upcoming cycle per project.
        Returns (updated_issues, skipped_identifiers).
        Skipped when no upcoming cycle exists for that project.
        """
        from collections import defaultdict
        from projects.models import Cycle

        issues = list(
            Issue.objects.filter(identifier__in=identifiers, project__organization=org)
            .select_related('project')
        )

        by_project: dict = defaultdict(list)
        for issue in issues:
            by_project[issue.project_id].append(issue)

        updated: list = []
        skipped: list = []

        for project_id, project_issues in by_project.items():
            from django.utils import timezone as tz
            today = tz.now().date()
            active = Cycle.objects.filter(
                project_id=project_id, start_date__lte=today, end_date__gte=today
            ).first()
            if active:
                next_cycle = (
                    Cycle.objects.filter(
                        project_id=project_id,
                        start_date__gt=active.end_date,
                    )
                    .order_by('start_date')
                    .first()
                )
            else:
                next_cycle = (
                    Cycle.objects.filter(project_id=project_id, start_date__gt=today)
                    .order_by('start_date')
                    .first()
                )

            if not next_cycle:
                skipped.extend(i.identifier for i in project_issues)
                continue

            for issue in project_issues:
                old_cycle_id = str(issue.cycle_id) if issue.cycle_id else None
                issue.cycle = next_cycle
                issue._skip_activity = True
                issue.save(update_fields=['cycle', 'updated_at'])
                Activity.objects.create(
                    issue=issue,
                    actor=actor,
                    verb=Activity.UPDATED,
                    data={'field': 'cycle_id', 'from': old_cycle_id, 'to': str(next_cycle.id)},
                )
                updated.append(issue)

        if updated:
            project_keys = {i.project.key for i in updated}
            _actor_id = str(actor.id)
            for key in project_keys:
                transaction.on_commit(lambda k=key: broadcast_board_update(
                    k, 'issue.bulk_updated',
                    {'actor_id': _actor_id, 'identifiers': identifiers},
                ))

        return updated, skipped

    # status string derived from workflow state type — keeps status field in sync
    _STATE_TYPE_TO_STATUS = {
        'backlog':   'backlog',
        'unstarted': 'todo',
        'started':   'in_progress',
        'completed': 'done',
        'cancelled': 'cancelled',
    }

    @staticmethod
    @transaction.atomic
    def move_issue(*, issue: Issue, actor, workflow_state_id, new_position: str) -> Issue:
        from projects.models import WorkflowState
        try:
            state = WorkflowState.objects.get(pk=workflow_state_id, project=issue.project)
        except WorkflowState.DoesNotExist:
            raise ValueError(f'WorkflowState {workflow_state_id} not found for this project')

        old_state_id = str(issue.workflow_state_id) if issue.workflow_state_id else None
        old_state_name = issue.workflow_state.name if issue.workflow_state_id and hasattr(issue, 'workflow_state') and issue.workflow_state else None
        if old_state_id and old_state_name is None:
            try:
                old_state_obj = WorkflowState.objects.get(pk=old_state_id)
                old_state_name = old_state_obj.name
            except WorkflowState.DoesNotExist:
                pass
        new_status = IssueService._STATE_TYPE_TO_STATUS.get(state.type, 'backlog')

        issue.workflow_state = state
        issue.status = new_status
        issue.position = new_position
        issue._skip_activity = True
        issue.save(update_fields=['workflow_state', 'status', 'position', 'updated_at'])

        Activity.objects.create(
            issue=issue,
            actor=actor,
            verb=Activity.MOVED,
            data={
                'from': old_state_id,
                'to': str(state.id),
                'from_state_name': old_state_name,
                'state_name': state.name,
            },
        )

        _project_key = issue.project.key
        _issue_id = str(issue.id)
        _identifier = issue.identifier
        _actor_id = str(actor.id)
        _org_id = str(issue.project.organization_id)
        _state_id = str(state.id)
        _state_name = state.name
        _actor_name = actor.full_name or actor.email
        _issue_title = issue.title

        transaction.on_commit(lambda: broadcast_board_update(
            _project_key, 'issue.moved',
            {
                'issue_id': _issue_id,
                'identifier': _identifier,
                'workflow_state_id': _state_id,
                'status': new_status,
                'position': new_position,
                'actor_id': _actor_id,
            },
        ))

        # Notify all subscribers except the actor about the status change
        _sub_ids = [
            str(uid) for uid in
            IssueSubscription.objects.filter(issue=issue)
            .exclude(user=actor)
            .values_list('user_id', flat=True)
        ]
        if _sub_ids:
            _payload = {
                'issue_id': _issue_id,
                'identifier': _identifier,
                'issue_title': _issue_title,
                'project_key': _project_key,
                'actor_id': _actor_id,
                'actor_name': _actor_name,
                'new_status': new_status,
                'status_label': _state_name,
            }
            transaction.on_commit(lambda ids=_sub_ids, p=_payload: fan_out_notification.delay(
                ids, _org_id, _issue_id, 'issue.status_changed',
                f'{_identifier} → {_state_name}', p,
            ))

        return issue

    @staticmethod
    @transaction.atomic
    def assign_issue(*, issue: Issue, assignee, actor) -> Issue:
        old_assignee = issue.assignee
        issue.assignee = assignee
        issue._skip_activity = True
        issue.save(update_fields=['assignee', 'updated_at'])

        Activity.objects.create(
            issue=issue,
            actor=actor,
            verb=Activity.ASSIGNED,
            data={
                'from': str(old_assignee.id) if old_assignee else None,
                'to': str(assignee.id) if assignee else None,
            },
        )

        if assignee:
            _subscribe(issue, assignee)
            if assignee != actor:
                _rid = str(assignee.id)
                _org_id = str(issue.project.organization_id)
                _issue_id = str(issue.id)
                _identifier = issue.identifier
                _base_data = {
                    'issue_id': _issue_id,
                    'identifier': _identifier,
                    'issue_title': issue.title,
                    'project_key': issue.project.key,
                    'actor_id': str(actor.id),
                    'actor_name': actor.full_name or actor.email,
                }
                transaction.on_commit(lambda: fan_out_notification.delay(
                    [_rid], _org_id, _issue_id, 'issue.assigned',
                    f'{_base_data["actor_name"]} assigned {_identifier} to you',
                    {**_base_data},
                ))
        return issue

    @staticmethod
    @transaction.atomic
    def bulk_update(*, identifiers: list, changes: dict, actor, org) -> list:
        if not org:
            return []
        ALLOWED_FIELDS = {'status', 'priority', 'assignee_id', 'cycle_id', 'workflow_state_id'}
        filtered = {k: v for k, v in changes.items() if k in ALLOWED_FIELDS}
        if not filtered:
            return []

        from organizations.models import Membership
        from projects.models import ProjectMember

        org_role = Membership.objects.filter(
            organization=org, user=actor,
        ).values_list('role', flat=True).first()
        is_elevated = org_role in ('owner', 'admin') or actor.is_staff

        issues = list(
            Issue.objects.filter(
                identifier__in=identifiers,
                project__organization=org,
            ).select_related('project')
        )

        if not is_elevated:
            allowed_project_ids = set(
                ProjectMember.objects.filter(
                    project__organization=org,
                    user=actor,
                ).values_list('project_id', flat=True)
            )
            issues = [i for i in issues if i.project_id in allowed_project_ids]

        label_ids = changes.get('label_ids')

        # Pre-fetch WorkflowStates scoped to each issue's own project so a state
        # from Project A cannot be applied to issues in Project B.
        bulk_workflow_state_map = {}
        if 'workflow_state_id' in filtered and filtered['workflow_state_id'] is not None:
            from projects.models import WorkflowState
            project_ids = {issue.project_id for issue in issues}
            bulk_workflow_state_map = {
                ws.project_id: ws
                for ws in WorkflowState.objects.filter(
                    pk=filtered['workflow_state_id'],
                    project_id__in=project_ids,
                )
            }

        for issue in issues:
            effective = dict(filtered)
            state = bulk_workflow_state_map.get(issue.project_id)
            if state is not None:
                effective['status'] = IssueService._STATE_TYPE_TO_STATUS.get(state.type, issue.status)
            elif 'workflow_state_id' in effective:
                effective.pop('workflow_state_id')

            for field, value in effective.items():
                old = getattr(issue, field, None)
                if old != value:
                    Activity.objects.create(
                        issue=issue,
                        actor=actor,
                        verb=Activity.UPDATED,
                        data={'field': field, 'from': str(old), 'to': str(value)},
                    )
                setattr(issue, field, value)
            # Invariant 7: bulk assign clears is_triage same as single-issue update.
            triage_cleared = False
            if 'assignee_id' in effective and issue.is_triage:
                Activity.objects.create(
                    issue=issue, actor=actor, verb=Activity.UPDATED,
                    data={'field': 'is_triage', 'from': 'True', 'to': 'False'},
                )
                issue.is_triage = False
                triage_cleared = True
            issue._skip_activity = True
            save_fields = list(effective.keys()) + ['updated_at']
            if triage_cleared:
                save_fields.append('is_triage')
            issue.save(update_fields=save_fields)
            if label_ids is not None:
                issue.labels.set(label_ids)

        project_keys = {issue.project.key for issue in issues}
        _actor_id = str(actor.id)
        for key in project_keys:
            transaction.on_commit(lambda k=key: broadcast_board_update(
                k, 'issue.bulk_updated',
                {'actor_id': _actor_id, 'identifiers': identifiers},
            ))

        return issues

    @staticmethod
    @transaction.atomic
    def delete_issue(*, issue: Issue, actor) -> None:
        _project_key = issue.project.key
        _issue_id = str(issue.id)
        _identifier = issue.identifier
        _actor_id = str(actor.id)
        issue.delete()
        # issue_count decremented via post_delete signal in signals.py
        transaction.on_commit(lambda: broadcast_board_update(
            _project_key, 'issue.deleted',
            {'issue_id': _issue_id, 'identifier': _identifier, 'actor_id': _actor_id},
        ))
