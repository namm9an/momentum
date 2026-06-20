from rest_framework import serializers

from users.serializers import UserSerializer
from .models import Activity, Attachment, Comment, Issue, IssueRelation, Label, SavedView, TimeLog


class AttachmentSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.SerializerMethodField()
    url = serializers.SerializerMethodField()

    class Meta:
        model = Attachment
        fields = ('id', 'filename', 'file_size', 'content_type', 'url',
                  'uploaded_by_name', 'created_at')
        read_only_fields = fields

    def get_uploaded_by_name(self, obj):
        if not obj.uploaded_by:
            return None
        return obj.uploaded_by.full_name or obj.uploaded_by.email

    def get_url(self, obj):
        request = self.context.get('request')
        if request:
            return request.build_absolute_uri(obj.file.url)
        return obj.file.url


class IssueRelationSerializer(serializers.ModelSerializer):
    issue = serializers.SerializerMethodField()
    direction = serializers.SerializerMethodField()

    class Meta:
        model = IssueRelation
        fields = ('id', 'relation_type', 'issue', 'direction')
        read_only_fields = ('id',)

    def get_issue(self, obj):
        context_issue_id = self.context.get('issue_id')
        if str(obj.source_id) == str(context_issue_id):
            return {'identifier': obj.target.identifier, 'title': obj.target.title, 'status': obj.target.status}
        return {'identifier': obj.source.identifier, 'title': obj.source.title, 'status': obj.source.status}

    def get_direction(self, obj):
        context_issue_id = self.context.get('issue_id')
        return 'outgoing' if str(obj.source_id) == str(context_issue_id) else 'incoming'


class SubIssueSerializer(serializers.ModelSerializer):
    assignee = UserSerializer(read_only=True)

    class Meta:
        model = Issue
        fields = ('id', 'identifier', 'title', 'status', 'priority', 'assignee')
        read_only_fields = fields


class LabelSerializer(serializers.ModelSerializer):
    class Meta:
        model = Label
        fields = ('id', 'name', 'color')
        read_only_fields = ('id',)


class IssueListSerializer(serializers.ModelSerializer):
    assignee = UserSerializer(read_only=True)
    labels = LabelSerializer(many=True, read_only=True)
    project_key = serializers.CharField(source='project.key', read_only=True)
    project_name = serializers.CharField(source='project.name', read_only=True)
    sub_issue_count = serializers.SerializerMethodField()
    completed_sub_issue_count = serializers.SerializerMethodField()
    epic_name = serializers.SerializerMethodField()
    cycle_name = serializers.SerializerMethodField()

    class Meta:
        model = Issue
        fields = (
            'id', 'identifier', 'title', 'status', 'priority',
            'position', 'assignee', 'labels', 'start_date', 'due_date', 'estimate',
            'cycle_id', 'cycle_name', 'parent_id', 'workflow_state_id', 'is_triage',
            'epic_id', 'epic_name',
            'sub_issue_count', 'completed_sub_issue_count',
            'project_key', 'project_name', 'created_at', 'updated_at',
        )
        read_only_fields = fields

    def get_epic_name(self, obj):
        if obj.epic_id:
            return obj.epic.name
        return None

    def get_cycle_name(self, obj):
        if obj.cycle_id:
            return obj.cycle.name
        return None

    def get_sub_issue_count(self, obj):
        return obj.sub_issues.count()

    def get_completed_sub_issue_count(self, obj):
        return obj.sub_issues.filter(status__in=['done', 'cancelled']).count()


class IssueDetailSerializer(serializers.ModelSerializer):
    creator = UserSerializer(read_only=True)
    assignee = UserSerializer(read_only=True)
    labels = LabelSerializer(many=True, read_only=True)
    sub_issues = SubIssueSerializer(many=True, read_only=True)
    parent = SubIssueSerializer(read_only=True)
    attachments = AttachmentSerializer(many=True, read_only=True)
    sub_issue_count = serializers.SerializerMethodField()
    completed_sub_issue_count = serializers.SerializerMethodField()
    relations = serializers.SerializerMethodField()
    epic_name = serializers.SerializerMethodField()
    cycle_name = serializers.SerializerMethodField()
    project_key = serializers.CharField(source='project.key', read_only=True)
    project_name = serializers.CharField(source='project.name', read_only=True)

    class Meta:
        model = Issue
        fields = (
            'id', 'identifier', 'title', 'description', 'status', 'priority',
            'position', 'creator', 'assignee', 'labels', 'start_date', 'due_date', 'estimate',
            'cycle_id', 'cycle_name', 'parent_id', 'parent', 'sub_issues', 'workflow_state_id', 'is_triage',
            'epic_id', 'epic_name',
            'sub_issue_count', 'completed_sub_issue_count', 'relations',
            'attachments',
            'project_key', 'project_name', 'created_at', 'updated_at',
        )
        read_only_fields = fields

    def get_epic_name(self, obj):
        if obj.epic_id:
            return obj.epic.name
        return None

    def get_cycle_name(self, obj):
        if obj.cycle_id:
            return obj.cycle.name
        return None

    def get_sub_issue_count(self, obj):
        return obj.sub_issues.count()

    def get_completed_sub_issue_count(self, obj):
        return obj.sub_issues.filter(status__in=['done', 'cancelled']).count()

    def get_relations(self, obj):
        outgoing = obj.outgoing_relations.select_related('target').all()
        incoming = obj.incoming_relations.select_related('source').all()
        result = []
        for r in outgoing:
            result.append({
                'id': str(r.id),
                'relation_type': r.relation_type,
                'direction': 'outgoing',
                'issue': {'identifier': r.target.identifier, 'title': r.target.title, 'status': r.target.status},
            })
        for r in incoming:
            result.append({
                'id': str(r.id),
                'relation_type': r.relation_type,
                'direction': 'incoming',
                'issue': {'identifier': r.source.identifier, 'title': r.source.title, 'status': r.source.status},
            })
        return result


class IssueCreateSerializer(serializers.ModelSerializer):
    assignee_id = serializers.UUIDField(required=False, allow_null=True)
    label_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, write_only=True
    )
    parent_id = serializers.UUIDField(required=False, allow_null=True)
    workflow_state_id = serializers.UUIDField(required=False, allow_null=True)
    epic_id = serializers.UUIDField(required=False, allow_null=True)
    cycle_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = Issue
        fields = (
            'title', 'description', 'priority',
            'assignee_id', 'label_ids', 'start_date', 'due_date', 'estimate', 'parent_id',
            'workflow_state_id', 'epic_id', 'cycle_id',
        )

    def validate_workflow_state_id(self, value):
        if value is None:
            return value
        from projects.models import WorkflowState
        project = self.context.get('project')
        if project and not WorkflowState.objects.filter(pk=value, project=project).exists():
            raise serializers.ValidationError('Invalid workflow state for this project.')
        return value

    def validate_parent_id(self, value):
        if value is None:
            return value
        project = self.context.get('project')
        if not Issue.objects.filter(pk=value, project=project).exists():
            raise serializers.ValidationError('Parent issue not found in this project.')
        # Nested sub-issues (a subtask under a subtask) are allowed, Zoho-style.
        return value

    def validate_epic_id(self, value):
        if value is None:
            return value
        from projects.models import Epic
        project = self.context.get('project')
        if project and not Epic.objects.filter(pk=value, project=project).exists():
            raise serializers.ValidationError('Invalid epic for this project.')
        return value

    def validate_cycle_id(self, value):
        if value is None:
            return value
        from projects.models import Cycle
        project = self.context.get('project')
        if project and not Cycle.objects.filter(pk=value, project=project).exists():
            raise serializers.ValidationError('Invalid sprint for this project.')
        return value

    def create(self, validated_data):
        label_ids = validated_data.pop('label_ids', [])
        issue = Issue.objects.create(**validated_data)
        if label_ids:
            issue.labels.set(label_ids)
        return issue


class IssueUpdateSerializer(serializers.ModelSerializer):
    assignee_id = serializers.UUIDField(required=False, allow_null=True)
    label_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, write_only=True
    )
    workflow_state_id = serializers.UUIDField(required=False, allow_null=True)
    epic_id = serializers.UUIDField(required=False, allow_null=True)
    cycle_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = Issue
        fields = (
            'title', 'description', 'priority',
            'assignee_id', 'label_ids', 'start_date', 'due_date', 'estimate',
            'workflow_state_id', 'epic_id', 'cycle_id',
        )

    def validate_cycle_id(self, value):
        if value is None:
            return value
        from projects.models import Cycle
        project = self.context.get('project')
        if project and not Cycle.objects.filter(pk=value, project=project).exists():
            raise serializers.ValidationError('Invalid cycle for this project.')
        return value

    def validate_epic_id(self, value):
        if value is None:
            return value
        from projects.models import Epic
        project = self.context.get('project')
        if project and not Epic.objects.filter(pk=value, project=project).exists():
            raise serializers.ValidationError('Invalid epic for this project.')
        return value

    def update(self, instance, validated_data):
        label_ids = validated_data.pop('label_ids', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if label_ids is not None:
            instance.labels.set(label_ids)
        return instance


class IssueMoveSerializer(serializers.Serializer):
    workflow_state_id = serializers.UUIDField()
    position = serializers.CharField(max_length=50)


class IssueRelationCreateSerializer(serializers.Serializer):
    target_identifier = serializers.CharField(max_length=20)
    relation_type = serializers.ChoiceField(choices=IssueRelation.RelationType.choices)


class ActivitySerializer(serializers.ModelSerializer):
    actor = UserSerializer(read_only=True)

    class Meta:
        model = Activity
        fields = ('id', 'actor', 'verb', 'data', 'created_at')
        read_only_fields = fields


class CommentSerializer(serializers.ModelSerializer):
    author = UserSerializer(read_only=True)

    class Meta:
        model = Comment
        fields = ('id', 'author', 'body', 'created_at', 'updated_at')
        read_only_fields = ('id', 'author', 'created_at', 'updated_at')


class BulkUpdateSerializer(serializers.Serializer):
    identifiers = serializers.ListField(
        child=serializers.CharField(), min_length=1, max_length=100
    )
    changes = serializers.DictField()


class BulkMoveNextSprintSerializer(serializers.Serializer):
    identifiers = serializers.ListField(
        child=serializers.CharField(), min_length=1, max_length=100
    )


class SavedViewSerializer(serializers.ModelSerializer):
    created_by_name = serializers.SerializerMethodField()
    project_id = serializers.UUIDField(required=False, allow_null=True)

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return None
        return obj.created_by.full_name or obj.created_by.email
    project_key = serializers.CharField(source='project.key', read_only=True, default=None)
    project_name = serializers.CharField(source='project.name', read_only=True, default=None)
    issue_count = serializers.SerializerMethodField()
    is_starred = serializers.SerializerMethodField()

    class Meta:
        model = SavedView
        fields = [
            'id', 'name', 'description', 'filters', 'is_shared', 'icon',
            'group_by', 'sort_by', 'project_id', 'project_key', 'project_name',
            'created_by', 'created_by_name', 'issue_count', 'is_starred', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_by', 'created_by_name', 'project_key', 'project_name', 'issue_count', 'is_starred', 'created_at', 'updated_at']

    def get_issue_count(self, obj):
        from .models import Issue
        from .views import _apply_view_filters
        from organizations.models import Membership
        request = self.context.get('request')
        qs = Issue.objects.filter(project__organization=obj.organization)
        if request and request.user.is_authenticated:
            org_role = Membership.objects.filter(
                organization=obj.organization, user=request.user,
            ).values_list('role', flat=True).first()
            is_elevated = org_role in ('owner', 'admin') or request.user.is_staff
            if not is_elevated:
                qs = qs.filter(project__members__user=request.user).distinct()
        if obj.project_id:
            qs = qs.filter(project_id=obj.project_id)
        return _apply_view_filters(qs, obj.filters or {}).count()

    def get_is_starred(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return False
        from .models import StarredView
        return StarredView.objects.filter(user=request.user, view=obj).exists()


class TimeLogSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.full_name', read_only=True)
    user_email = serializers.CharField(source='user.email', read_only=True)

    class Meta:
        model = TimeLog
        fields = ['id', 'hours', 'logged_date', 'note', 'user', 'user_name', 'user_email', 'created_at']
        read_only_fields = ['id', 'user', 'user_name', 'user_email', 'created_at']
