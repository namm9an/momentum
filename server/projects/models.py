from django.conf import settings
from django.db import models

from core.models import BaseModel


class Initiative(BaseModel):
    organization = models.ForeignKey('organizations.Organization', on_delete=models.CASCADE, related_name='initiatives')
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=[('planning', 'Planning'), ('active', 'Active'), ('completed', 'Completed')],
        default='planning'
    )
    color = models.CharField(max_length=7, default='#6366F1')

    class Meta:
        db_table = 'projects_initiative'
        ordering = ['start_date', 'name']

    def __str__(self):
        return self.name


class Epic(BaseModel):
    project = models.ForeignKey('Project', on_delete=models.CASCADE, related_name='epics')
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=[
        ('backlog', 'Backlog'),
        ('in_progress', 'In Progress'),
        ('done', 'Done'),
        ('cancelled', 'Cancelled'),
    ], default='backlog')
    color = models.CharField(max_length=7, default='#6366F1')
    owner = models.ForeignKey(
        'users.User', null=True, blank=True,
        on_delete=models.SET_NULL, related_name='owned_epics'
    )
    target_date = models.DateField(null=True, blank=True)
    initiative = models.ForeignKey(
        'Initiative', null=True, blank=True,
        on_delete=models.SET_NULL, related_name='epics'
    )

    class Meta:
        db_table = 'projects_epic'
        ordering = ['created_at']

    def __str__(self):
        return f'{self.project.key} — {self.name}'

    @property
    def progress(self):
        total = self.issues.count()
        if total == 0:
            return 0
        completed = self.issues.filter(
            models.Q(workflow_state__type__in=['completed', 'cancelled']) |
            models.Q(workflow_state__isnull=True, status__in=['done', 'cancelled'])
        ).count()
        return round((completed / total) * 100)


class WorkflowState(BaseModel):
    class StateType(models.TextChoices):
        BACKLOG = 'backlog', 'Backlog'
        UNSTARTED = 'unstarted', 'Unstarted'
        STARTED = 'started', 'Started'
        COMPLETED = 'completed', 'Completed'
        CANCELLED = 'cancelled', 'Cancelled'

    project = models.ForeignKey('Project', on_delete=models.CASCADE, related_name='workflow_states')
    name = models.CharField(max_length=50)
    color = models.CharField(max_length=7, default='#6366f1')
    type = models.CharField(max_length=20, choices=StateType.choices, default=StateType.UNSTARTED)
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = 'projects_workflowstate'
        ordering = ['position']
        unique_together = ('project', 'name')

    def __str__(self):
        return f'{self.project.key} — {self.name}'


class Cycle(BaseModel):
    project = models.ForeignKey('Project', on_delete=models.CASCADE, related_name='cycles')
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    start_date = models.DateField()
    end_date = models.DateField()
    status = models.CharField(
        max_length=20,
        choices=[('upcoming', 'Upcoming'), ('active', 'Active'), ('completed', 'Completed')],
        default='upcoming',
    )

    class Meta:
        db_table = 'projects_cycle'
        ordering = ['-start_date']
        constraints = [
            models.CheckConstraint(
                check=models.Q(end_date__gt=models.F('start_date')),
                name='cycle_end_after_start',
            )
        ]

    def __str__(self):
        return f'{self.project.key} — {self.name}'


class Project(BaseModel):
    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='projects',
    )
    name = models.CharField(max_length=150)
    key = models.CharField(max_length=10)  # e.g. "PLT", "MOB"
    description = models.TextField(blank=True)
    lead = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='led_projects',
    )
    icon = models.CharField(max_length=10, blank=True, default='📋')
    color = models.CharField(max_length=7, blank=True, default='#6366f1')
    issue_count = models.PositiveIntegerField(default=0)
    start_date = models.DateField(null=True, blank=True)
    target_date = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=[('planning', 'Planning'), ('active', 'Active'), ('completed', 'Completed')],
        default='active',
    )

    class Meta:
        db_table = 'projects_project'
        unique_together = ('organization', 'key')
        ordering = ['name']

    def __str__(self):
        return f'{self.key} — {self.name}'


class ProjectMember(BaseModel):
    ROLE_CHOICES = [('member', 'Member'), ('admin', 'Admin'), ('owner', 'Owner')]

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='members')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='project_memberships',
    )
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='member')

    class Meta:
        db_table = 'projects_projectmember'
        unique_together = ('project', 'user')
        ordering = ['role', 'user__email']

    def __str__(self):
        return f'{self.user.email} @ {self.project.key} ({self.role})'


class CycleSnapshot(BaseModel):
    cycle = models.ForeignKey(Cycle, on_delete=models.CASCADE, related_name='snapshots')
    date = models.DateField()
    total_points = models.PositiveIntegerField(default=0)
    completed_points = models.PositiveIntegerField(default=0)
    total_issues = models.PositiveIntegerField(default=0)
    completed_issues = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'projects_cyclesnapshot'
        unique_together = ('cycle', 'date')
        ordering = ['date']

    def __str__(self):
        return f'{self.cycle} — {self.date}'


class ProjectFlowSnapshot(BaseModel):
    project = models.ForeignKey('Project', on_delete=models.CASCADE, related_name='flow_snapshots')
    date = models.DateField()
    state_name = models.CharField(max_length=100)
    count = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'projects_projectflowsnapshot'
        ordering = ['date', 'state_name']
        unique_together = [('project', 'date', 'state_name')]

    def __str__(self):
        return f'{self.project.key} — {self.date} — {self.state_name}'
