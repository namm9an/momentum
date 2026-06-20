from django.contrib.postgres.search import SearchQuery, SearchRank, SearchVector
from django.db import models
from django.db.models import Q
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.generics import ListAPIView
from rest_framework.permissions import BasePermission, IsAuthenticated, SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import ModelViewSet, GenericViewSet
from rest_framework import mixins
from rest_framework.filters import OrderingFilter
from django_filters.rest_framework import DjangoFilterBackend

from core.permissions import OrgScopedPermission
from organizations.permissions import IsOrgAdminOrOwner, IsOrgMember
from .filters import IssueFilterSet
from .models import Attachment, Comment, Issue, IssueRelation, IssueSubscription, Label, SavedView, TimeLog
from .serializers import (
    ActivitySerializer,
    AttachmentSerializer,
    BulkUpdateSerializer,
    BulkMoveNextSprintSerializer,
    CommentSerializer,
    IssueCreateSerializer,
    IssueDetailSerializer,
    IssueListSerializer,
    IssueMoveSerializer,
    IssueRelationCreateSerializer,
    IssueUpdateSerializer,
    LabelSerializer,
    SavedViewSerializer,
    TimeLogSerializer,
)
from .services import IssueService


class IsAuthorOrReadOnly(BasePermission):
    """Allow read to any authenticated user; write only to the comment author."""

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        return obj.author_id == request.user.id


class IssueViewSet(ModelViewSet):
    permission_classes = (IsAuthenticated, OrgScopedPermission, IsOrgMember)
    lookup_field = 'identifier'

    def get_permissions(self):
        if self.action == 'destroy':
            return [IsAuthenticated(), OrgScopedPermission(), IsOrgAdminOrOwner()]
        return super().get_permissions()
    filterset_class = IssueFilterSet
    ordering_fields = ('position', 'created_at', 'priority', 'status')
    ordering = ('position',)

    def get_queryset(self):
        org = self.request.organization
        project_key = self.kwargs.get('project_key', '').upper()
        if not org or not project_key:
            return Issue.objects.none()
        qs = (
            Issue.objects.filter(
                project__organization=org,
                project__key=project_key,
            )
            .select_related('creator', 'assignee', 'project', 'epic')
            .prefetch_related('labels', 'sub_issues__assignee', 'attachments')
            .order_by('position')
        )
        # LEGACY: is_triage field is archived — no longer used to gate visibility.
        # Triage filtering is available via IssueFilterSet when ?is_triage= is explicitly passed.
        return qs

    def get_serializer_class(self):
        if self.action == 'create':
            return IssueCreateSerializer
        if self.action in ('partial_update', 'update'):
            return IssueUpdateSerializer
        if self.action == 'retrieve':
            return IssueDetailSerializer
        return IssueListSerializer

    def get_object(self):
        self.kwargs['identifier'] = self.kwargs['identifier'].upper()
        return super().get_object()

    def create(self, request, *args, **kwargs):
        org = request.organization
        project_key = self.kwargs.get('project_key', '').upper()
        if not org:
            return Response(
                {'error': {'code': 'no_workspace', 'message': 'X-Organization-Slug header required.'}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        from projects.models import Project, ProjectMember
        try:
            project = Project.objects.get(organization=org, key=project_key)
        except Project.DoesNotExist:
            return Response(
                {'error': {'code': 'not_found', 'message': 'Project not found.'}},
                status=status.HTTP_404_NOT_FOUND,
            )

        from organizations.models import Membership
        org_role = Membership.objects.filter(
            organization=org, user=request.user
        ).values_list('role', flat=True).first()
        is_elevated = org_role in ('owner', 'admin')

        if not is_elevated and not ProjectMember.objects.filter(project=project, user=request.user).exists():
            return Response(
                {'error': {'code': 'not_a_member', 'message': 'You are not a member of this team. Ask your admin to add you before creating tasks.'}},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = IssueCreateSerializer(data=request.data, context={'request': request, 'project': project})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        # State C (Incoming) when assignee_id field is absent from validated_data.
        # State B (Unassigned) when assignee_id is present and null.
        # State A (Assigned) when assignee_id is present and a UUID.
        # IssueCreateSerializer has is_triage removed from its fields — never writable by clients.
        _is_triage = 'assignee_id' not in data

        issue = IssueService.create_issue(
            project=project,
            creator=request.user,
            title=data['title'],
            description=data.get('description', ''),
            priority=data.get('priority', Issue.Priority.NONE),
            assignee_id=data.get('assignee_id'),
            due_date=data.get('due_date'),
            estimate=data.get('estimate'),
            parent_id=data.get('parent_id'),
            workflow_state_id=data.get('workflow_state_id'),
            epic_id=data.get('epic_id'),
            cycle_id=data.get('cycle_id'),
            is_triage=_is_triage,
        )
        label_ids = data.get('label_ids', [])
        if label_ids:
            issue.labels.set(label_ids)

        return Response(IssueDetailSerializer(issue).data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, *args, **kwargs):
        issue = self.get_object()

        # Members cannot change sprint assignment
        if 'cycle_id' in request.data:
            from organizations.permissions import IsOrgAdminOrOwner
            if not IsOrgAdminOrOwner().has_permission(request, self):
                return Response(
                    {'error': {'code': 'forbidden', 'message': 'Only admins and owners can change sprint assignment.'}},
                    status=status.HTTP_403_FORBIDDEN,
                )

        # Members may only change status/workflow of issues assigned to them
        if 'status' in request.data or 'workflow_state_id' in request.data:
            from organizations.permissions import can_change_issue_status
            if not can_change_issue_status(request, issue):
                return Response(
                    {'error': {'code': 'forbidden', 'message': 'You can only change the status of tasks assigned to you.'}},
                    status=status.HTTP_403_FORBIDDEN,
                )

        from projects.models import Project
        project = Project.objects.filter(organization=request.organization, key=self.kwargs.get('project_key', '').upper()).first()
        serializer = IssueUpdateSerializer(issue, data=request.data, partial=True, context={'request': request, 'project': project})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        # Extract non-model fields before passing to service
        label_ids = data.pop('label_ids', None)
        updated = IssueService.update_issue(issue=issue, actor=request.user, **data)
        if label_ids is not None:
            updated.labels.set(label_ids)

        return Response(IssueDetailSerializer(updated).data)

    def destroy(self, request, *args, **kwargs):
        issue = self.get_object()
        IssueService.delete_issue(issue=issue, actor=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['post'], url_path='move')
    def move(self, request, **kwargs):
        issue = self.get_object()

        # Members may only move (change workflow state of) issues assigned to them
        from organizations.permissions import can_change_issue_status
        if not can_change_issue_status(request, issue):
            return Response(
                {'error': {'code': 'forbidden', 'message': 'You can only move tasks assigned to you.'}},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = IssueMoveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            updated = IssueService.move_issue(
                issue=issue,
                actor=request.user,
                workflow_state_id=serializer.validated_data['workflow_state_id'],
                new_position=serializer.validated_data['position'],
            )
        except ValueError as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(IssueDetailSerializer(updated).data)

    @action(detail=True, methods=['post'], url_path='quick-status')
    def quick_status(self, request, **kwargs):
        """Set status from a canonical string; auto-resolves matching workflow state."""
        issue = self.get_object()

        from organizations.permissions import can_change_issue_status
        if not can_change_issue_status(request, issue):
            return Response(
                {'error': {'code': 'forbidden', 'message': 'You can only change the status of tasks assigned to you.'}},
                status=status.HTTP_403_FORBIDDEN,
            )

        new_status = request.data.get('status')
        valid = {s for s, _ in Issue.Status.choices}
        if new_status not in valid:
            return Response({'error': 'Invalid status.'}, status=status.HTTP_400_BAD_REQUEST)

        _STATUS_TO_TYPE = {v: k for k, v in IssueService._STATE_TYPE_TO_STATUS.items()}
        target_type = _STATUS_TO_TYPE.get(new_status)

        from projects.models import WorkflowState
        wf_state = None
        if target_type:
            wf_state = WorkflowState.objects.filter(
                project=issue.project, type=target_type,
            ).order_by('position').first()

        update_data = {'status': new_status}
        if wf_state:
            update_data['workflow_state_id'] = wf_state.id

        updated = IssueService.update_issue(issue=issue, actor=request.user, **update_data)
        return Response(IssueDetailSerializer(updated).data)

    @action(detail=True, methods=['post'], url_path='set-cycle')
    def set_cycle(self, request, **kwargs):
        issue = self.get_object()
        if not IsOrgAdminOrOwner().has_permission(request, self):
            return Response(
                {'error': {'code': 'forbidden', 'message': 'Only admins and owners can change sprint assignment.'}},
                status=status.HTTP_403_FORBIDDEN,
            )
        from projects.models import Cycle
        cycle_id = request.data.get('cycle_id')
        if cycle_id is None:
            issue.cycle = None
        else:
            try:
                issue.cycle = Cycle.objects.get(pk=cycle_id, project=issue.project)
            except Cycle.DoesNotExist:
                return Response({'error': 'Cycle not found.'}, status=status.HTTP_400_BAD_REQUEST)
        issue.save(update_fields=['cycle', 'updated_at'])
        return Response(IssueDetailSerializer(issue).data)

    @action(detail=True, methods=['get'], url_path='activity')
    def activity(self, request, **kwargs):
        issue = self.get_object()
        activities = issue.activities.select_related('actor').order_by('created_at')
        return Response(ActivitySerializer(activities, many=True).data)

    @action(detail=True, methods=['get', 'post'], url_path='comments')
    def comments(self, request, **kwargs):
        issue = self.get_object()
        if request.method == 'GET':
            qs = issue.comments.select_related('author').order_by('created_at')
            return Response(CommentSerializer(qs, many=True).data)

        serializer = CommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        body = serializer.validated_data['body']
        comment = Comment.objects.create(
            issue=issue,
            author=request.user,
            body=body,
        )

        from .models import Activity
        Activity.objects.create(
            issue=issue,
            actor=request.user,
            verb=Activity.COMMENTED,
            data={'comment_id': str(comment.id)},
        )

        # Subscribe commenter
        IssueSubscription.objects.get_or_create(issue=issue, user=request.user)

        # Parse @mentions and auto-subscribe mentioned users
        import re as _re
        from django.db.models import Q as DQ
        from django.contrib.auth import get_user_model as _get_user_model
        _User = _get_user_model()
        mentioned_words = set(_re.findall(r'@(\w+)', body))
        _mentioned_user_ids = []
        for word in mentioned_words:
            candidates = _User.objects.filter(
                DQ(full_name__istartswith=word) | DQ(email__istartswith=word)
            ).exclude(id=request.user.id)[:5]
            for u in candidates:
                IssueSubscription.objects.get_or_create(issue=issue, user=u)
                _mid = str(u.id)
                if _mid not in _mentioned_user_ids:
                    _mentioned_user_ids.append(_mid)

        from django.db import transaction
        from notifications.tasks import fan_out_notification
        actor = request.user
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
            'comment_preview': body[:120],
        }
        sub_ids = [
            str(uid) for uid in
            IssueSubscription.objects.filter(issue=issue)
            .exclude(user=actor)
            .values_list('user_id', flat=True)
        ]
        if sub_ids:
            transaction.on_commit(lambda: fan_out_notification.delay(
                sub_ids, _org_id, _issue_id, 'issue.comment',
                f'New comment on {_identifier}',
                {**_base_data},
            ))

        if _mentioned_user_ids:
            transaction.on_commit(lambda: fan_out_notification.delay(
                _mentioned_user_ids, _org_id, _issue_id, 'issue.mentioned',
                f'{actor.full_name or actor.email} mentioned you in {_identifier}',
                {**_base_data},
            ))

        from .tasks import broadcast_board_update
        broadcast_board_update(
            issue.project.key,
            'comment.created',
            {'identifier': issue.identifier, 'comment_id': str(comment.id)},
        )

        return Response(CommentSerializer(comment).data, status=status.HTTP_201_CREATED)


class IssueRelationViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.DestroyModelMixin,
    GenericViewSet,
):
    permission_classes = (IsAuthenticated, OrgScopedPermission, IsOrgMember)

    def _get_issue(self):
        org = self.request.organization
        project_key = self.kwargs.get('project_key', '').upper()
        identifier = self.kwargs.get('identifier', '').upper()
        return Issue.objects.get(
            project__organization=org,
            project__key=project_key,
            identifier=identifier,
        )

    def get_queryset(self):
        try:
            issue = self._get_issue()
        except Issue.DoesNotExist:
            return IssueRelation.objects.none()
        return IssueRelation.objects.filter(
            models.Q(source=issue) | models.Q(target=issue)
        ).select_related('source', 'target')

    def list(self, request, *args, **kwargs):
        try:
            issue = self._get_issue()
        except Issue.DoesNotExist:
            return Response([], status=status.HTTP_200_OK)
        qs = IssueRelation.objects.filter(
            models.Q(source=issue) | models.Q(target=issue)
        ).select_related('source', 'target')
        result = []
        for r in qs:
            direction = 'outgoing' if r.source_id == issue.id else 'incoming'
            other = r.target if direction == 'outgoing' else r.source
            result.append({
                'id': str(r.id),
                'relation_type': r.relation_type,
                'direction': direction,
                'issue': {'identifier': other.identifier, 'title': other.title, 'status': other.status},
            })
        return Response(result)

    def create(self, request, *args, **kwargs):
        try:
            issue = self._get_issue()
        except Issue.DoesNotExist:
            return Response({'error': 'Issue not found'}, status=status.HTTP_404_NOT_FOUND)

        serializer = IssueRelationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        target_identifier = serializer.validated_data['target_identifier'].upper()
        relation_type = serializer.validated_data['relation_type']

        try:
            target = Issue.objects.get(project=issue.project, identifier=target_identifier)
        except Issue.DoesNotExist:
            return Response({'error': 'Target issue not found'}, status=status.HTTP_404_NOT_FOUND)

        if target.id == issue.id:
            return Response({'error': 'An issue cannot relate to itself'}, status=status.HTTP_400_BAD_REQUEST)

        relation, created = IssueRelation.objects.get_or_create(
            source=issue,
            target=target,
            relation_type=relation_type,
        )
        return Response({
            'id': str(relation.id),
            'relation_type': relation.relation_type,
            'direction': 'outgoing',
            'issue': {'identifier': target.identifier, 'title': target.title, 'status': target.status},
        }, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        try:
            issue = self._get_issue()
        except Issue.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        try:
            relation = IssueRelation.objects.get(
                Q(source=issue) | Q(target=issue),
                pk=self.kwargs['pk'],
            )
        except IssueRelation.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        relation.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CommentViewSet(
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    GenericViewSet,
):
    permission_classes = (IsAuthenticated, IsAuthorOrReadOnly)
    serializer_class = CommentSerializer
    http_method_names = ['patch', 'delete', 'head', 'options']

    def get_queryset(self):
        return Comment.objects.select_related('author').all()


class LabelViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.DestroyModelMixin,
    GenericViewSet,
):
    permission_classes = (IsAuthenticated, OrgScopedPermission, IsOrgMember)
    serializer_class = LabelSerializer

    def get_queryset(self):
        org = self.request.organization
        if not org:
            return Label.objects.none()
        return Label.objects.filter(organization=org)

    def perform_create(self, serializer):
        serializer.save(organization=self.request.organization)


class MyIssuesView(ListAPIView):
    """All issues assigned to or created by the current user across the entire workspace."""
    permission_classes = (IsAuthenticated, OrgScopedPermission)
    serializer_class = IssueListSerializer
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_class = IssueFilterSet
    ordering_fields = ('status', 'priority', 'due_date', 'created_at')
    ordering = ('-created_at',)

    def get_queryset(self):
        from django.db.models import Q
        org = self.request.organization
        if not org:
            return Issue.objects.none()
        return (
            Issue.objects
            .filter(
                Q(assignee=self.request.user) | Q(creator=self.request.user),
                project__organization=org,
            )
            .distinct()
            .select_related('project', 'creator', 'assignee', 'epic', 'cycle')
            .prefetch_related('labels')
        )


class BulkUpdateView(APIView):
    permission_classes = [IsAuthenticated, OrgScopedPermission, IsOrgMember]

    def post(self, request):
        serializer = BulkUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        identifiers = serializer.validated_data['identifiers']
        changes = serializer.validated_data['changes']

        # Members may only bulk-change status/workflow of issues assigned to them
        if 'status' in changes or 'workflow_state_id' in changes:
            if not IsOrgAdminOrOwner().has_permission(request, self):
                not_owned = Issue.objects.filter(
                    project__organization=request.organization,
                    identifier__in=identifiers,
                ).exclude(assignee=request.user).exists()
                if not_owned:
                    return Response(
                        {'error': {'code': 'forbidden', 'message': 'You can only change the status of tasks assigned to you.'}},
                        status=status.HTTP_403_FORBIDDEN,
                    )

        updated = IssueService.bulk_update(
            identifiers=identifiers,
            changes=changes,
            actor=request.user,
            org=request.organization,
        )
        return Response(IssueListSerializer(updated, many=True).data)


class BulkMoveNextSprintView(APIView):
    permission_classes = [IsAuthenticated, OrgScopedPermission, IsOrgAdminOrOwner]

    def post(self, request):
        serializer = BulkMoveNextSprintSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated, skipped = IssueService.bulk_move_to_next_sprint(
            identifiers=serializer.validated_data['identifiers'],
            actor=request.user,
            org=request.organization,
        )
        return Response({
            'updated': IssueListSerializer(updated, many=True).data,
            'skipped': skipped,
        })


class TimeLogViewSet(ModelViewSet):
    serializer_class = TimeLogSerializer
    permission_classes = (IsAuthenticated, OrgScopedPermission, IsOrgMember)
    pagination_class = None
    http_method_names = ['get', 'post', 'delete', 'head', 'options']

    def get_queryset(self):
        if not self.request.organization:
            return TimeLog.objects.none()
        project_key = self.kwargs.get('project_key', '').upper()
        identifier = self.kwargs.get('issue_identifier', '').upper()
        return TimeLog.objects.filter(
            issue__project__organization=self.request.organization,
            issue__project__key=project_key,
            issue__identifier=identifier,
        ).select_related('user')

    def perform_create(self, serializer):
        project_key = self.kwargs.get('project_key', '').upper()
        identifier = self.kwargs.get('issue_identifier', '').upper()
        issue = Issue.objects.get(
            project__organization=self.request.organization,
            project__key=project_key,
            identifier=identifier,
        )
        serializer.save(user=self.request.user, issue=issue)


class AttachmentViewSet(
    mixins.CreateModelMixin,
    mixins.DestroyModelMixin,
    GenericViewSet,
):
    serializer_class = AttachmentSerializer
    permission_classes = (IsAuthenticated, OrgScopedPermission, IsOrgMember)
    pagination_class = None

    def _get_issue(self):
        from projects.models import Project, ProjectMember
        from organizations.models import Membership
        org = self.request.organization
        project_key = self.kwargs.get('project_key', '').upper()
        identifier = self.kwargs.get('issue_identifier', '').upper()
        try:
            project = Project.objects.get(organization=org, key=project_key)
        except Project.DoesNotExist:
            from rest_framework.exceptions import NotFound
            raise NotFound('Project not found.')
        if not self.request.user.is_staff:
            role = Membership.objects.filter(
                organization=org, user=self.request.user,
            ).values_list('role', flat=True).first()
            if role not in ('owner', 'admin'):
                if not ProjectMember.objects.filter(project=project, user=self.request.user).exists():
                    from rest_framework.exceptions import NotFound
                    raise NotFound('Project not found.')
        try:
            return Issue.objects.get(project=project, identifier=identifier)
        except Issue.DoesNotExist:
            from rest_framework.exceptions import NotFound
            raise NotFound('Issue not found.')

    def get_queryset(self):
        if not self.request.organization:
            return Attachment.objects.none()
        project_key = self.kwargs.get('project_key', '').upper()
        identifier = self.kwargs.get('issue_identifier', '').upper()
        return Attachment.objects.filter(
            issue__project__organization=self.request.organization,
            issue__project__key=project_key,
            issue__identifier=identifier,
        )

    def create(self, request, *args, **kwargs):
        issue = self._get_issue()
        f = request.FILES.get('file')
        if not f:
            return Response({'error': 'No file provided.'}, status=status.HTTP_400_BAD_REQUEST)
        if f.size > 10 * 1024 * 1024:
            return Response({'error': 'File exceeds 10 MB limit.'}, status=status.HTTP_400_BAD_REQUEST)
        if issue.attachments.count() >= 10:
            return Response({'error': 'Maximum 10 attachments per task.'}, status=status.HTTP_400_BAD_REQUEST)
        attachment = Attachment.objects.create(
            issue=issue,
            uploaded_by=request.user,
            file=f,
            filename=f.name,
            file_size=f.size,
            content_type=f.content_type or 'application/octet-stream',
        )
        serializer = self.get_serializer(attachment, context={'request': request})
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    def destroy(self, request, *args, **kwargs):
        attachment = self.get_object()
        from organizations.models import Membership
        org = request.organization
        role = Membership.objects.filter(
            organization=org, user=request.user,
        ).values_list('role', flat=True).first()
        if role not in ('owner', 'admin') and attachment.uploaded_by_id != request.user.id:
            return Response({'error': 'Not allowed.'}, status=status.HTTP_403_FORBIDDEN)
        attachment.file.delete(save=False)
        attachment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SearchView(APIView):
    permission_classes = (IsAuthenticated, OrgScopedPermission, IsOrgMember)

    def get(self, request):
        q = request.query_params.get('q', '').strip()
        if not q or len(q) < 2:
            return Response({'results': [], 'count': 0})

        org = request.organization
        query = SearchQuery(q, search_type='websearch')
        vector = SearchVector('title', 'description', config='english')

        from organizations.models import Membership
        issues_qs = Issue.objects.filter(project__organization=org)
        if not request.user.is_staff:
            role = Membership.objects.filter(
                organization=org, user=request.user,
            ).values_list('role', flat=True).first()
            if role not in ('owner', 'admin'):
                issues_qs = issues_qs.filter(project__members__user=request.user)

        issues = (
            issues_qs
            .select_related('assignee', 'creator', 'project')
            .prefetch_related('labels')
            .annotate(rank=SearchRank(vector, query))
            .filter(rank__gt=0)
            .order_by('-rank')[:20]
        )

        data = IssueListSerializer(issues, many=True).data
        return Response({'results': data, 'count': len(data)})


def _apply_view_filters(qs, filters: dict):
    """Apply saved-view filters to an Issue queryset.

    Supports both legacy list format {"status": ["todo"]}
    and compound operator format {"assignee": {"op": "is_empty"}}.
    """
    import uuid as _uuid

    def _apply_spec(qs, spec, field_lookup, is_label=False):
        if isinstance(spec, list):
            if not spec:
                return qs
            if is_label:
                try:
                    [_uuid.UUID(str(v)) for v in spec]
                    return qs.filter(labels__id__in=spec).distinct()
                except (ValueError, AttributeError):
                    return qs.filter(labels__name__in=spec).distinct()
            return qs.filter(**{f'{field_lookup}__in': spec})
        if not isinstance(spec, dict):
            return qs
        op = spec.get('op')
        if op == 'is_empty':
            return qs.filter(**{f'{field_lookup}__isnull': True})
        if op == 'is_not_empty':
            return qs.filter(**{f'{field_lookup}__isnull': False})
        if op == 'in':
            vals = spec.get('values', [])
            if not vals:
                return qs
            if is_label:
                try:
                    [_uuid.UUID(str(v)) for v in vals]
                    return qs.filter(labels__id__in=vals).distinct()
                except (ValueError, AttributeError):
                    return qs.filter(labels__name__in=vals).distinct()
            return qs.filter(**{f'{field_lookup}__in': vals})
        return qs

    if 'status' in filters:
        qs = _apply_spec(qs, filters['status'], 'status')
    if 'priority' in filters:
        qs = _apply_spec(qs, filters['priority'], 'priority')
    if 'assignee' in filters:
        qs = _apply_spec(qs, filters['assignee'], 'assignee_id')
    if 'label' in filters:
        qs = _apply_spec(qs, filters['label'], 'labels', is_label=True)
    if filters.get('has_cycle') is True:
        qs = qs.filter(cycle__isnull=False)
    elif filters.get('has_cycle') is False:
        qs = qs.filter(cycle__isnull=True)
    # LEGACY: is_triage archived — only filter when explicitly present in the saved view config.
    if filters.get('is_triage') is True:
        qs = qs.filter(is_triage=True)
    elif filters.get('is_triage') is False:
        qs = qs.filter(is_triage=False)
    return qs


class SavedViewViewSet(ModelViewSet):
    serializer_class = SavedViewSerializer
    permission_classes = (IsAuthenticated, OrgScopedPermission, IsOrgMember)
    pagination_class = None
    http_method_names = ['get', 'post', 'patch', 'delete', 'head', 'options']

    def get_queryset(self):
        if not self.request.organization:
            return SavedView.objects.none()
        qs = SavedView.objects.filter(organization=self.request.organization)
        if not self.request.user.is_staff:
            qs = qs.filter(
                models.Q(created_by=self.request.user) |
                models.Q(is_shared=True, project__isnull=True) |
                models.Q(is_shared=True, project__isnull=False, project__members__user=self.request.user)
            ).distinct()
        return qs

    def perform_create(self, serializer):
        from organizations.models import Membership
        from rest_framework.exceptions import PermissionDenied

        is_shared = serializer.validated_data.get('is_shared', False)
        project_id = serializer.validated_data.get('project_id')

        if is_shared and not project_id:
            role = Membership.objects.filter(
                user=self.request.user,
                organization=self.request.organization,
            ).values_list('role', flat=True).first()
            if role not in ('admin', 'owner'):
                raise PermissionDenied('Only admins and owners can create workspace-wide views.')

        serializer.save(
            organization=self.request.organization,
            created_by=self.request.user,
        )

    def perform_update(self, serializer):
        from organizations.models import Membership
        from rest_framework.exceptions import PermissionDenied

        instance = serializer.instance
        is_shared = serializer.validated_data.get('is_shared', instance.is_shared)
        project_id = serializer.validated_data.get('project_id', instance.project_id)

        if is_shared and not project_id:
            role = Membership.objects.filter(
                user=self.request.user,
                organization=self.request.organization,
            ).values_list('role', flat=True).first()
            if role not in ('owner', 'admin'):
                raise PermissionDenied('Only admins and owners can create workspace-wide views.')

        serializer.save()

    @action(detail=True, methods=['post'], url_path='star')
    def star(self, request, **kwargs):
        from .models import StarredView
        view = self.get_object()
        StarredView.objects.get_or_create(user=request.user, view=view)
        return Response({'is_starred': True})

    @action(detail=True, methods=['post'], url_path='unstar')
    def unstar(self, request, **kwargs):
        from .models import StarredView
        view = self.get_object()
        StarredView.objects.filter(user=request.user, view=view).delete()
        return Response({'is_starred': False})

    @action(detail=True, methods=['get'], url_path='issues')
    def issues(self, request, **kwargs):
        """Return issues matching this saved view's filters, with optional ephemeral overrides."""
        import json
        view = self.get_object()
        filters = dict(view.filters or {})

        extra_raw = request.query_params.get('extra_filters')
        if extra_raw:
            try:
                extra = json.loads(extra_raw)
                if isinstance(extra, dict):
                    filters.update(extra)
            except (ValueError, TypeError):
                pass

        from organizations.models import Membership
        org_role = Membership.objects.filter(
            organization=request.organization, user=request.user,
        ).values_list('role', flat=True).first()
        is_elevated = org_role in ('owner', 'admin') or request.user.is_staff

        qs = (
            Issue.objects
            .filter(project__organization=request.organization)
            .select_related('creator', 'assignee', 'project', 'epic', 'cycle')
            .prefetch_related('labels', 'sub_issues__assignee')
        )
        if not is_elevated:
            qs = qs.filter(project__members__user=request.user).distinct()
        if view.project_id:
            qs = qs.filter(project=view.project)
        qs = _apply_view_filters(qs, filters)

        sort_map = {
            '-updated_at': '-updated_at',
            '-created_at': '-created_at',
            'priority': 'priority',
            'due_date': 'due_date',
        }
        order = sort_map.get(view.sort_by or '', '-updated_at')
        qs = qs.order_by(order)
        return Response(IssueListSerializer(qs[:200], many=True).data)
