import datetime

from django.conf import settings
from django.db import models

from core.models import BaseModel


class Label(BaseModel):
    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='labels',
    )
    name = models.CharField(max_length=50)
    color = models.CharField(max_length=7, default='#6366f1')

    class Meta:
        db_table = 'issues_label'
        unique_together = ('organization', 'name')
        ordering = ['name']

    def __str__(self):
        return self.name


class Issue(BaseModel):
    class Status(models.TextChoices):
        BACKLOG = 'backlog', 'Backlog'
        TODO = 'todo', 'Todo'
        IN_PROGRESS = 'in_progress', 'In Progress'
        IN_REVIEW = 'in_review', 'In Review'
        DONE = 'done', 'Done'
        CANCELLED = 'cancelled', 'Cancelled'

    class Priority(models.TextChoices):
        URGENT = 'urgent', 'Urgent'
        HIGH = 'high', 'High'
        MEDIUM = 'medium', 'Medium'
        LOW = 'low', 'Low'
        NONE = 'none', 'No Priority'

    project = models.ForeignKey(
        'projects.Project',
        on_delete=models.CASCADE,
        related_name='issues',
    )
    identifier = models.CharField(max_length=20)  # e.g. "PLT-42"
    title = models.CharField(max_length=300)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.BACKLOG)
    priority = models.CharField(max_length=20, choices=Priority.choices, default=Priority.NONE)
    position = models.CharField(max_length=50, default='a0')  # fractional index
    creator = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_issues',
    )
    assignee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_issues',
    )
    labels = models.ManyToManyField(Label, blank=True, related_name='issues')
    cycle = models.ForeignKey(
        'projects.Cycle',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='issues',
    )
    parent = models.ForeignKey(
        'self',
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name='sub_issues',
    )
    workflow_state = models.ForeignKey(
        'projects.WorkflowState',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='issues',
    )
    epic = models.ForeignKey(
        'projects.Epic',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='issues',
    )
    is_triage = models.BooleanField(default=False)
    start_date = models.DateField(null=True, blank=True)
    due_date = models.DateField(null=True, blank=True)
    estimate = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        db_table = 'issues_issue'
        unique_together = ('project', 'identifier')
        ordering = ['position']

    def __str__(self):
        return f'{self.identifier}: {self.title}'


class IssueRelation(BaseModel):
    class RelationType(models.TextChoices):
        BLOCKS = 'blocks', 'Blocks'
        BLOCKED_BY = 'blocked_by', 'Blocked by'
        DUPLICATES = 'duplicates', 'Duplicates'
        RELATES_TO = 'relates_to', 'Relates to'

    source = models.ForeignKey(Issue, on_delete=models.CASCADE, related_name='outgoing_relations')
    target = models.ForeignKey(Issue, on_delete=models.CASCADE, related_name='incoming_relations')
    relation_type = models.CharField(max_length=20, choices=RelationType.choices)

    class Meta:
        db_table = 'issues_issuerelation'
        unique_together = ('source', 'target', 'relation_type')

    def __str__(self):
        return f'{self.source.identifier} {self.relation_type} {self.target.identifier}'


class TimeLog(BaseModel):
    issue = models.ForeignKey('Issue', on_delete=models.CASCADE, related_name='timelogs')
    user = models.ForeignKey('users.User', on_delete=models.CASCADE, related_name='timelogs')
    hours = models.DecimalField(max_digits=5, decimal_places=2)
    logged_date = models.DateField(default=datetime.date.today)
    note = models.TextField(blank=True)

    class Meta:
        db_table = 'issues_timelog'
        ordering = ['-logged_date', '-created_at']


class SavedView(BaseModel):
    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='saved_views',
    )
    name = models.CharField(max_length=100)
    filters = models.JSONField(default=dict)
    created_by = models.ForeignKey(
        'users.User',
        on_delete=models.CASCADE,
        related_name='saved_views',
    )
    is_shared = models.BooleanField(default=False)
    icon = models.CharField(max_length=50, blank=True)
    description = models.CharField(max_length=255, blank=True, default='')
    project = models.ForeignKey(
        'projects.Project', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='saved_views',
    )
    group_by = models.CharField(
        max_length=50, blank=True, default='status',
        choices=[
            ('status', 'Status'), ('priority', 'Priority'),
            ('assignee', 'Assignee'), ('label', 'Label'), ('none', 'None'),
        ],
    )
    sort_by = models.CharField(
        max_length=50, blank=True, default='-updated_at',
        choices=[
            ('-updated_at', 'Last updated'), ('-created_at', 'Created'),
            ('priority', 'Priority'), ('due_date', 'Due date'),
        ],
    )

    class Meta:
        db_table = 'issues_savedview'
        ordering = ['name']


class StarredView(BaseModel):
    user = models.ForeignKey(
        'users.User', on_delete=models.CASCADE, related_name='starred_views'
    )
    view = models.ForeignKey(
        SavedView, on_delete=models.CASCADE, related_name='starred_by'
    )

    class Meta:
        db_table = 'issues_starredview'
        unique_together = ('user', 'view')


class Activity(BaseModel):
    CREATED = 'created'
    MOVED = 'moved'
    ASSIGNED = 'assigned'
    COMMENTED = 'commented'
    LABELLED = 'labelled'
    UPDATED = 'updated'
    DELETED = 'deleted'

    VERB_CHOICES = [
        (CREATED, 'Created'),
        (MOVED, 'Moved'),
        (ASSIGNED, 'Assigned'),
        (COMMENTED, 'Commented'),
        (LABELLED, 'Labelled'),
        (UPDATED, 'Updated'),
        (DELETED, 'Deleted'),
    ]

    issue = models.ForeignKey(Issue, on_delete=models.CASCADE, related_name='activities')
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='activities',
    )
    verb = models.CharField(max_length=50, choices=VERB_CHOICES)
    data = models.JSONField(default=dict)

    class Meta:
        db_table = 'issues_activity'
        ordering = ['created_at']

    def __str__(self):
        return f'{self.actor} {self.verb} {self.issue.identifier}'


class Comment(BaseModel):
    issue = models.ForeignKey(Issue, on_delete=models.CASCADE, related_name='comments')
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='comments',
    )
    body = models.TextField()

    class Meta:
        db_table = 'issues_comment'
        ordering = ['created_at']

    def __str__(self):
        return f'Comment by {self.author} on {self.issue.identifier}'


class IssueSubscription(BaseModel):
    issue = models.ForeignKey(Issue, on_delete=models.CASCADE, related_name='subscriptions')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='issue_subscriptions',
    )

    class Meta:
        db_table = 'issues_issuesubscription'
        unique_together = ('issue', 'user')

    def __str__(self):
        return f'{self.user} → {self.issue.identifier}'


class Attachment(BaseModel):
    issue = models.ForeignKey(Issue, on_delete=models.CASCADE, related_name='attachments')
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
    )
    file = models.FileField(upload_to='attachments/%Y/%m/')
    filename = models.CharField(max_length=255)
    file_size = models.PositiveIntegerField()
    content_type = models.CharField(max_length=100)

    class Meta:
        db_table = 'issues_attachment'
        ordering = ['created_at']

    def __str__(self):
        return f'{self.filename} on {self.issue.identifier}'
