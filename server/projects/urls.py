from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import CycleViewSet, EpicViewSet, ProjectMemberViewSet, ProjectViewSet, WorkflowStateViewSet

router = DefaultRouter()
router.register('', ProjectViewSet, basename='project')

urlpatterns = [
    path('', include(router.urls)),
    path('<str:project_key>/flow/', ProjectViewSet.as_view({'get': 'flow'}), name='project-flow'),
    path(
        '<str:project_key>/cycles/',
        include([
            path('', CycleViewSet.as_view({'get': 'list', 'post': 'create'}), name='cycle-list'),
            path('active/', CycleViewSet.as_view({'get': 'active_cycle'}), name='cycle-active'),
            path('velocity/', CycleViewSet.as_view({'get': 'velocity'}), name='cycle-velocity'),
            path('<uuid:pk>/', CycleViewSet.as_view({'get': 'retrieve', 'patch': 'partial_update', 'delete': 'destroy'}), name='cycle-detail'),
            path('<uuid:pk>/burndown/', CycleViewSet.as_view({'get': 'burndown'}), name='cycle-burndown'),
        ]),
    ),
    path(
        '<str:project_key>/workflow-states/',
        include([
            path('', WorkflowStateViewSet.as_view({'get': 'list', 'post': 'create'}), name='workflowstate-list'),
            path('<uuid:pk>/', WorkflowStateViewSet.as_view({'patch': 'partial_update', 'delete': 'destroy'}), name='workflowstate-detail'),
        ]),
    ),
    path(
        '<str:project_key>/epics/',
        include([
            path('', EpicViewSet.as_view({'get': 'list', 'post': 'create'}), name='epic-list'),
            path('<uuid:pk>/', EpicViewSet.as_view({'get': 'retrieve', 'patch': 'partial_update', 'delete': 'destroy'}), name='epic-detail'),
        ]),
    ),
    path(
        '<str:project_key>/members/',
        include([
            path('', ProjectMemberViewSet.as_view({'get': 'list', 'post': 'create'}), name='projectmember-list'),
            path('<uuid:pk>/', ProjectMemberViewSet.as_view({'delete': 'destroy'}), name='projectmember-detail'),
        ]),
    ),
]
