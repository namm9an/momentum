from rest_framework import serializers

from users.serializers import UserSerializer
from .models import Membership, Organization


class WorkspaceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ('id', 'name', 'slug', 'logo_url', 'created_at')
        read_only_fields = ('id', 'created_at')

    def validate_slug(self, value):
        if Organization.objects.filter(slug=value).exists():
            raise serializers.ValidationError('A workspace with this slug already exists.')
        return value


class MembershipSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    projects = serializers.SerializerMethodField()
    open_issue_count = serializers.SerializerMethodField()
    active_issues = serializers.SerializerMethodField()

    class Meta:
        model = Membership
        fields = ('id', 'user', 'role', 'created_at', 'projects', 'open_issue_count', 'active_issues')
        read_only_fields = ('id', 'user', 'created_at', 'projects', 'open_issue_count', 'active_issues')

    def get_projects(self, obj):
        from projects.models import ProjectMember
        pms = ProjectMember.objects.filter(
            user=obj.user, project__organization=obj.organization
        ).select_related('project')
        return [{'key': pm.project.key, 'name': pm.project.name} for pm in pms]

    def get_open_issue_count(self, obj):
        from issues.models import Issue
        return Issue.objects.filter(
            assignee=obj.user,
            project__organization=obj.organization,
        ).exclude(status__in=['done', 'cancelled']).count()

    def get_active_issues(self, obj):
        from issues.models import Issue
        issues = (
            Issue.objects
            .filter(assignee=obj.user, project__organization=obj.organization)
            .exclude(status__in=['done', 'cancelled'])
            .only('identifier', 'title', 'status')
            .order_by('-updated_at')[:5]
        )
        return [{'identifier': i.identifier, 'title': i.title, 'status': i.status} for i in issues]


class MembershipUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Membership
        fields = ('role',)

    def validate_role(self, value):
        if value not in (Membership.OWNER, Membership.ADMIN, Membership.MEMBER):
            raise serializers.ValidationError('Invalid role.')
        return value


class InviteMemberSerializer(serializers.Serializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(
        choices=[Membership.ADMIN, Membership.MEMBER],
        default=Membership.MEMBER,
    )
