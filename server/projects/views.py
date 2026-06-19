from rest_framework import status
from rest_framework.decorators import action
from rest_framework.generics import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from core.permissions import OrgScopedPermission
from organizations.models import Membership
from organizations.permissions import IsOrgAdminOrOwner, IsOrgMember
from .models import Cycle, CycleSnapshot, Epic, Initiative, Project, ProjectFlowSnapshot, ProjectMember, WorkflowState
from .permissions import ProjectPermission
from .serializers import (
    CycleCreateSerializer,
    CycleDetailSerializer,
    CycleSerializer,
    EpicSerializer,
    InitiativeSerializer,
    ProjectCreateSerializer,
    ProjectDetailSerializer,
    ProjectListSerializer,
    ProjectMemberSerializer,
    WorkflowStateSerializer,
)


_DEFAULT_WORKFLOW_STATES = [
    {'name': 'Backlog',      'color': '#6b7280', 'type': 'backlog'},
    {'name': 'Todo',         'color': '#94a3b8', 'type': 'unstarted'},
    {'name': 'In Progress',  'color': '#f59e0b', 'type': 'started'},
    {'name': 'In Review',    'color': '#3b82f6', 'type': 'started'},
    {'name': 'Done',         'color': '#10b981', 'type': 'completed'},
    {'name': 'Stopped',      'color': '#f59e0b', 'type': 'cancelled'},
]


def _seed_default_workflow_states(project):
    for i, state in enumerate(_DEFAULT_WORKFLOW_STATES):
        WorkflowState.objects.get_or_create(
            project=project,
            name=state['name'],
            defaults={'color': state['color'], 'type': state['type'], 'position': i},
        )


def _get_project_for_member(request, project_key):
    """Resolve project by org+key, raising DoesNotExist for non-members who lack access."""
    org = request.organization
    key = project_key.upper()
    project = Project.objects.get(organization=org, key=key)
    if not request.user.is_staff:
        role = Membership.objects.filter(
            organization=org, user=request.user,
        ).values_list('role', flat=True).first()
        if role not in ('owner', 'admin'):
            if not ProjectMember.objects.filter(project=project, user=request.user).exists():
                raise Project.DoesNotExist
    return project


class WorkflowStateViewSet(ModelViewSet):
    permission_classes = (OrgScopedPermission, IsOrgMember)
    serializer_class = WorkflowStateSerializer
    pagination_class = None
    http_method_names = ('get', 'post', 'patch', 'delete', 'head', 'options')

    def get_permissions(self):
        if self.request.method not in ('GET', 'HEAD', 'OPTIONS'):
            return [OrgScopedPermission(), IsOrgAdminOrOwner()]
        return super().get_permissions()

    def _get_project(self):
        return _get_project_for_member(self.request, self.kwargs.get('project_key', ''))

    def get_queryset(self):
        try:
            project = self._get_project()
        except Project.DoesNotExist:
            return WorkflowState.objects.none()
        return WorkflowState.objects.filter(project=project)

    def perform_create(self, serializer):
        project = self._get_project()
        last_pos = (
            WorkflowState.objects.filter(project=project)
            .values_list('position', flat=True)
            .order_by('-position')
            .first()
        )
        serializer.save(project=project, position=(last_pos + 1) if last_pos is not None else 0)


class ProjectViewSet(ModelViewSet):
    permission_classes = (OrgScopedPermission, ProjectPermission)
    lookup_field = 'key'
    http_method_names = ('get', 'post', 'patch', 'delete', 'head', 'options')

    def get_queryset(self):
        org = self.request.organization
        if not org:
            return Project.objects.none()
        qs = Project.objects.filter(organization=org).select_related('lead').order_by('name')
        if not self.request.user.is_staff:
            role = Membership.objects.filter(
                organization=org, user=self.request.user,
            ).values_list('role', flat=True).first()
            if role not in ('owner', 'admin'):
                qs = qs.filter(members__user=self.request.user)
        return qs

    def get_serializer_class(self):
        if self.action == 'create':
            return ProjectCreateSerializer
        if self.action in ('retrieve', 'partial_update'):
            return ProjectDetailSerializer
        return ProjectListSerializer

    def get_object(self):
        # Key is stored uppercase; normalise lookup
        self.kwargs['key'] = self.kwargs['key'].upper()
        return super().get_object()

    def create(self, request, *args, **kwargs):
        if not request.organization:
            return Response(
                {'error': {'code': 'no_workspace', 'message': 'X-Organization-Slug header required.'}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        project = serializer.save()
        _seed_default_workflow_states(project)
        return Response(
            ProjectDetailSerializer(project).data,
            status=status.HTTP_201_CREATED,
        )

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        return Response(ProjectDetailSerializer(instance).data)

    @action(detail=False, methods=['get'], url_path='my-memberships')
    def my_memberships(self, request, **kwargs):
        org = request.organization
        if not org:
            return Response([])
        from .models import ProjectMember
        project_ids = ProjectMember.objects.filter(
            project__organization=org,
            user=request.user,
        ).values_list('project_id', flat=True)
        qs = self.get_queryset().filter(id__in=project_ids)
        return Response(ProjectListSerializer(qs, many=True).data)

    @action(detail=False, methods=['get'], url_path='flow')
    def flow(self, request, **kwargs):
        from django.utils import timezone
        project = get_object_or_404(
            Project,
            organization=request.organization,
            key=self.kwargs.get('project_key', '').upper(),
        )
        from datetime import timedelta
        thirty_days_ago = timezone.now().date() - timedelta(days=30)
        snapshots = ProjectFlowSnapshot.objects.filter(
            project=project,
            date__gte=thirty_days_ago,
        ).order_by('date', 'state_name')

        data = [
            {
                'date': str(s.date),
                'state_name': s.state_name,
                'count': s.count,
            }
            for s in snapshots
        ]
        return Response(data)


class CycleViewSet(ModelViewSet):
    permission_classes = (OrgScopedPermission, IsOrgMember)
    pagination_class = None
    http_method_names = ('get', 'post', 'patch', 'delete', 'head', 'options')

    def get_permissions(self):
        if self.request.method not in ('GET', 'HEAD', 'OPTIONS'):
            return [OrgScopedPermission(), IsOrgAdminOrOwner()]
        return super().get_permissions()

    def _get_project(self):
        return _get_project_for_member(self.request, self.kwargs.get('project_key', ''))

    def get_queryset(self):
        try:
            project = self._get_project()
        except Project.DoesNotExist:
            return Cycle.objects.none()
        return Cycle.objects.filter(project=project).prefetch_related('issues')

    def get_serializer_class(self):
        if self.action == 'create':
            return CycleCreateSerializer
        if self.action == 'retrieve':
            return CycleDetailSerializer
        return CycleSerializer

    def create(self, request, *args, **kwargs):
        project = self._get_project()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cycle = serializer.save(project=project)
        return Response(CycleSerializer(cycle).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], url_path='active')
    def active_cycle(self, request, **kwargs):
        from datetime import date
        today = date.today()
        try:
            project = self._get_project()
        except Project.DoesNotExist:
            return Response(None)
        cycle = (
            Cycle.objects
            .filter(project=project, start_date__lte=today, end_date__gte=today)
            .prefetch_related('issues')
            .order_by('-start_date')
            .first()
        )
        if not cycle:
            return Response(None)
        return Response(CycleDetailSerializer(cycle).data)

    @action(detail=True, methods=['get'], url_path='burndown')
    def burndown(self, request, **kwargs):
        cycle = self.get_object()
        snapshots = CycleSnapshot.objects.filter(cycle=cycle).order_by('date')
        if not snapshots.exists():
            return Response([])

        total_points = snapshots.first().total_points or 0
        num_days = (cycle.end_date - cycle.start_date).days + 1

        data = []
        for i, snap in enumerate(snapshots):
            ideal_remaining = round(total_points * (1 - (i / max(num_days - 1, 1))), 1) if num_days > 1 else 0
            data.append({
                'date': snap.date.isoformat(),
                'total_points': snap.total_points,
                'completed_points': snap.completed_points,
                'remaining_points': (snap.total_points or 0) - (snap.completed_points or 0),
                'ideal_remaining': ideal_remaining,
            })
        return Response(data)

    @action(detail=False, methods=['get'], url_path='velocity')
    def velocity(self, request, **kwargs):
        try:
            project = self._get_project()
        except Project.DoesNotExist:
            return Response([])
        from django.utils import timezone
        today = timezone.now().date()
        cycles = Cycle.objects.filter(
            project=project, end_date__lt=today
        ).order_by('-end_date')[:10]

        from django.db.models import Count as DjCount, Q as DjQ
        from issues.models import Issue as IssueModel

        cycle_ids = [c.id for c in cycles]
        stopped_by_cycle: dict[str, int] = {}
        if cycle_ids:
            for row in (
                IssueModel.objects
                .filter(cycle_id__in=cycle_ids, status='cancelled')
                .values('cycle_id')
                .annotate(n=DjCount('id'))
            ):
                stopped_by_cycle[str(row['cycle_id'])] = row['n']

        data = []
        for cycle in cycles:
            last_snap = CycleSnapshot.objects.filter(cycle=cycle).order_by('-date').first()
            data.append({
                'cycle_id': str(cycle.id),
                'cycle_name': cycle.name,
                'start_date': cycle.start_date.isoformat() if cycle.start_date else None,
                'end_date': cycle.end_date.isoformat() if cycle.end_date else None,
                'completed_points': last_snap.completed_points if last_snap else 0,
                'total_points': last_snap.total_points if last_snap else 0,
                'completed_issues': last_snap.completed_issues if last_snap else 0,
                'total_issues': last_snap.total_issues if last_snap else 0,
                'stopped_issues': stopped_by_cycle.get(str(cycle.id), 0),
            })
        return Response(list(reversed(data)))


class EpicViewSet(ModelViewSet):
    serializer_class = EpicSerializer
    permission_classes = [OrgScopedPermission, IsOrgMember]
    pagination_class = None
    http_method_names = ('get', 'post', 'patch', 'delete', 'head', 'options')

    def get_permissions(self):
        if self.request.method in ('GET', 'HEAD', 'OPTIONS'):
            return [IsAuthenticated(), OrgScopedPermission(), IsOrgMember()]
        if self.request.method == 'DELETE':
            return [IsAuthenticated(), OrgScopedPermission(), IsOrgAdminOrOwner()]
        return super().get_permissions()

    def _get_project(self):
        return _get_project_for_member(self.request, self.kwargs.get('project_key', ''))

    def get_queryset(self):
        try:
            project = self._get_project()
        except (Project.DoesNotExist, KeyError):
            return Epic.objects.none()
        return Epic.objects.filter(project=project).order_by('created_at')

    def perform_create(self, serializer):
        project = self._get_project()
        serializer.save(project=project)


class InitiativeViewSet(ModelViewSet):
    serializer_class = InitiativeSerializer
    permission_classes = [OrgScopedPermission, IsOrgMember]
    pagination_class = None
    http_method_names = ('get', 'post', 'patch', 'delete', 'head', 'options')

    def get_queryset(self):
        org = self.request.organization
        if not self.request.user.is_staff:
            role = Membership.objects.filter(
                organization=org, user=self.request.user,
            ).values_list('role', flat=True).first()
            if role not in ('owner', 'admin'):
                has_any_project = ProjectMember.objects.filter(
                    project__organization=org, user=self.request.user,
                ).exists()
                if not has_any_project:
                    return Initiative.objects.none()
        return Initiative.objects.filter(organization=org)

    def perform_create(self, serializer):
        serializer.save(organization=self.request.organization)


class ProjectMemberViewSet(ModelViewSet):
    serializer_class = ProjectMemberSerializer
    permission_classes = [OrgScopedPermission, IsOrgMember]
    pagination_class = None
    http_method_names = ('get', 'post', 'delete', 'head', 'options')

    def _get_project(self):
        org = self.request.organization
        key = self.kwargs.get('project_key', '').upper()
        return get_object_or_404(Project, organization=org, key=key)

    def get_queryset(self):
        project = self._get_project()
        return ProjectMember.objects.filter(project=project).select_related('user')

    def create(self, request, *args, **kwargs):
        project = self._get_project()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user_id = serializer.validated_data['user_id']
        from users.models import User
        from organizations.models import Membership
        user = get_object_or_404(User, pk=user_id)
        if not Membership.objects.filter(organization=project.organization, user=user).exists():
            return Response(
                {'error': 'User is not a member of this workspace.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        member, created = ProjectMember.objects.get_or_create(
            project=project,
            user=user,
            defaults={'role': serializer.validated_data.get('role', 'member')},
        )
        if created:
            try:
                from notifications.tasks import fan_out_notification
                actor_name = request.user.full_name or request.user.email
                fan_out_notification.delay(
                    recipient_ids=[str(user.id)],
                    org_id=str(project.organization_id),
                    issue_id=None,
                    notif_type='project.member_added',
                    title=f'{actor_name} added you to {project.name}',
                    data={'project_key': project.key, 'project_name': project.name, 'actor_name': actor_name},
                )
            except Exception:
                pass
        return Response(
            ProjectMemberSerializer(member).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
