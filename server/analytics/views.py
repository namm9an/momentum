from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import OrgScopedPermission
from organizations.permissions import IsOrgMember
from projects.models import Project, ProjectMember
from .services import DashboardService


class DashboardView(APIView):
    permission_classes = (IsAuthenticated, OrgScopedPermission, IsOrgMember)

    def get(self, request):
        org = request.organization
        project_key = request.query_params.get('project_key', '').upper()
        project = None
        if project_key:
            try:
                project = Project.objects.get(organization=org, key=project_key)
            except Project.DoesNotExist:
                from rest_framework.exceptions import NotFound
                raise NotFound(f"Project '{project_key}' not found in this workspace.")
            if not ProjectMember.objects.filter(project=project, user=request.user).exists():
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("You do not have access to this project.")

        # No project selected = personal view, always scope to the requesting user
        user = request.user if not project else None
        stats = DashboardService.get_stats(org=org, project=project, user=user)
        return Response(stats)
