import django_filters

from .models import Issue


class IssueFilterSet(django_filters.FilterSet):
    status = django_filters.ChoiceFilter(choices=Issue.Status.choices)
    priority = django_filters.ChoiceFilter(choices=Issue.Priority.choices)
    assignee_id = django_filters.UUIDFilter(field_name='assignee_id')
    label = django_filters.UUIDFilter(field_name='labels__id')
    search = django_filters.CharFilter(field_name='title', lookup_expr='icontains')

    cycle = django_filters.UUIDFilter(field_name='cycle_id')
    epic = django_filters.UUIDFilter(field_name='epic_id')
    is_triage = django_filters.BooleanFilter(field_name='is_triage')
    triage_queue = django_filters.BooleanFilter(method='filter_triage_queue')

    class Meta:
        model = Issue
        fields = ('status', 'priority', 'assignee_id', 'label', 'search', 'cycle', 'epic', 'is_triage', 'triage_queue')

    def filter_triage_queue(self, queryset, name, value):
        # Returns all tasks with no individual owner: both State B (Unassigned) and State C (Incoming).
        # This is intentionally assignee_id__isnull, NOT is_triage=True — see Triage Philosophy.
        if value is True:
            return queryset.filter(assignee_id__isnull=True)
        return queryset
