from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import AttachmentViewSet, BulkMoveNextSprintView, BulkUpdateView, CommentViewSet, IssueRelationViewSet, IssueViewSet, LabelViewSet, MyIssuesView, TimeLogViewSet

router = DefaultRouter()
router.register('labels', LabelViewSet, basename='label')
router.register('comments', CommentViewSet, basename='comment')

urlpatterns = [
    # Issues nested under projects: /api/v1/projects/<key>/issues/
    path(
        'projects/<str:project_key>/issues/',
        include([
            path('', IssueViewSet.as_view({'get': 'list', 'post': 'create'}), name='issue-list'),
            path(
                '<str:identifier>/',
                IssueViewSet.as_view({
                    'get': 'retrieve',
                    'patch': 'partial_update',
                    'delete': 'destroy',
                }),
                name='issue-detail',
            ),
            path(
                '<str:identifier>/move/',
                IssueViewSet.as_view({'post': 'move'}),
                name='issue-move',
            ),
            path(
                '<str:identifier>/activity/',
                IssueViewSet.as_view({'get': 'activity'}),
                name='issue-activity',
            ),
            path(
                '<str:identifier>/comments/',
                IssueViewSet.as_view({'get': 'comments', 'post': 'comments'}),
                name='issue-comments',
            ),
            path(
                '<str:identifier>/set-cycle/',
                IssueViewSet.as_view({'post': 'set_cycle'}),
                name='issue-set-cycle',
            ),
            path(
                '<str:identifier>/relations/',
                IssueRelationViewSet.as_view({'get': 'list', 'post': 'create'}),
                name='issue-relations',
            ),
            path(
                '<str:identifier>/relations/<uuid:pk>/',
                IssueRelationViewSet.as_view({'delete': 'destroy'}),
                name='issue-relation-detail',
            ),
            path(
                '<str:issue_identifier>/timelogs/',
                TimeLogViewSet.as_view({'get': 'list', 'post': 'create'}),
                name='issue-timelogs',
            ),
            path(
                '<str:issue_identifier>/timelogs/<uuid:pk>/',
                TimeLogViewSet.as_view({'delete': 'destroy'}),
                name='issue-timelog-detail',
            ),
            path(
                '<str:issue_identifier>/attachments/',
                AttachmentViewSet.as_view({'post': 'create'}),
                name='issue-attachments',
            ),
            path(
                '<str:issue_identifier>/attachments/<uuid:pk>/',
                AttachmentViewSet.as_view({'delete': 'destroy'}),
                name='issue-attachment-detail',
            ),
        ]),
    ),
    # Bulk update: /api/v1/issues/bulk-update/
    path('issues/bulk-update/', BulkUpdateView.as_view(), name='issues-bulk-update'),
    path('issues/bulk-move-next-sprint/', BulkMoveNextSprintView.as_view(), name='issues-bulk-move-next-sprint'),
    # My issues (cross-project): /api/v1/me/issues/
    path('me/issues/', MyIssuesView.as_view(), name='my-issues'),
    # Labels: /api/v1/labels/
    path('', include(router.urls)),
]
