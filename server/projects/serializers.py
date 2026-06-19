from datetime import date

from rest_framework import serializers

from users.serializers import UserSerializer
from .models import Cycle, Epic, Initiative, Project, ProjectMember, WorkflowState


class WorkflowStateSerializer(serializers.ModelSerializer):
    issue_count = serializers.SerializerMethodField()

    class Meta:
        model = WorkflowState
        fields = ('id', 'name', 'color', 'type', 'position', 'issue_count')
        read_only_fields = ('id', 'issue_count')

    def get_issue_count(self, obj):
        return obj.issues.count()


class ProjectListSerializer(serializers.ModelSerializer):
    lead = UserSerializer(read_only=True)

    class Meta:
        model = Project
        fields = ('id', 'name', 'key', 'description', 'lead', 'icon', 'color', 'issue_count', 'start_date', 'target_date', 'status', 'created_at')
        read_only_fields = ('id', 'issue_count', 'created_at')


class ProjectDetailSerializer(serializers.ModelSerializer):
    lead = UserSerializer(read_only=True)

    class Meta:
        model = Project
        fields = ('id', 'name', 'key', 'description', 'lead', 'icon', 'color', 'issue_count', 'start_date', 'target_date', 'status', 'created_at', 'updated_at')
        read_only_fields = ('id', 'key', 'issue_count', 'created_at', 'updated_at')


class ProjectCreateSerializer(serializers.ModelSerializer):
    lead_id = serializers.UUIDField(required=False, allow_null=True)
    start_date = serializers.DateField(required=False, allow_null=True)
    target_date = serializers.DateField(required=False, allow_null=True)
    status = serializers.ChoiceField(
        choices=['planning', 'active', 'completed'],
        default='active',
        required=False,
    )

    class Meta:
        model = Project
        fields = ('name', 'key', 'description', 'lead_id', 'icon', 'color', 'start_date', 'target_date', 'status')

    def validate_key(self, value):
        value = value.upper().strip()
        org = self.context['request'].organization
        if org and Project.objects.filter(organization=org, key=value).exists():
            raise serializers.ValidationError('A project with this key already exists in the workspace.')
        return value

    def create(self, validated_data):
        validated_data['organization'] = self.context['request'].organization
        return super().create(validated_data)


class ProjectMemberSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    user_id = serializers.UUIDField(write_only=True)

    class Meta:
        model = ProjectMember
        fields = ('id', 'user', 'user_id', 'role', 'created_at')
        read_only_fields = ('id', 'created_at')


def _compute_cycle_status(start_date, end_date):
    today = date.today()
    if end_date < today:
        return 'completed'
    if start_date <= today:
        return 'active'
    return 'upcoming'


class CycleSerializer(serializers.ModelSerializer):
    progress = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta:
        model = Cycle
        fields = ('id', 'name', 'status', 'start_date', 'end_date', 'progress', 'created_at')
        read_only_fields = fields

    def get_status(self, obj):
        return _compute_cycle_status(obj.start_date, obj.end_date)

    def get_progress(self, obj):
        total = obj.issues.count()
        if not total:
            return 0
        done = obj.issues.filter(status__in=['done', 'cancelled']).count()
        return round(done / total * 100)


class CycleDetailSerializer(serializers.ModelSerializer):
    progress = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()
    issue_counts_by_status = serializers.SerializerMethodField()

    class Meta:
        model = Cycle
        fields = (
            'id', 'name', 'description', 'status', 'start_date', 'end_date',
            'progress', 'issue_counts_by_status', 'created_at', 'updated_at',
        )
        read_only_fields = fields

    def get_status(self, obj):
        return _compute_cycle_status(obj.start_date, obj.end_date)

    def get_progress(self, obj):
        total = obj.issues.count()
        if not total:
            return 0
        done = obj.issues.filter(status__in=['done', 'cancelled']).count()
        return round(done / total * 100)

    def get_issue_counts_by_status(self, obj):
        from django.db.models import Count
        counts = obj.issues.values('status').annotate(n=Count('id'))
        return {row['status']: row['n'] for row in counts}


class CycleCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Cycle
        fields = ('name', 'description', 'start_date', 'end_date')

    def validate(self, data):
        if data.get('end_date') and data.get('start_date') and data['end_date'] <= data['start_date']:
            raise serializers.ValidationError({'end_date': 'end_date must be after start_date.'})
        return data


class EpicSerializer(serializers.ModelSerializer):
    issue_count = serializers.SerializerMethodField()
    owner_name = serializers.SerializerMethodField()
    initiative_name = serializers.CharField(source='initiative.name', read_only=True, allow_null=True)
    initiative_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = Epic
        fields = ['id', 'name', 'description', 'status', 'color', 'owner', 'owner_name',
                  'target_date', 'initiative_id', 'initiative_name',
                  'issue_count', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_issue_count(self, obj):
        return obj.issues.count()

    def get_owner_name(self, obj):
        if obj.owner:
            return obj.owner.full_name or obj.owner.email
        return None

    def validate_initiative_id(self, value):
        if value is None:
            return value
        request = self.context.get('request')
        if request and not Initiative.objects.filter(id=value, organization=request.organization).exists():
            raise serializers.ValidationError("Initiative not found in this workspace.")
        return value


class InitiativeSerializer(serializers.ModelSerializer):
    epic_count = serializers.SerializerMethodField()

    class Meta:
        model = Initiative
        fields = ['id', 'name', 'description', 'start_date', 'end_date', 'status', 'color',
                  'epic_count', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_epic_count(self, obj):
        return obj.epics.count()
