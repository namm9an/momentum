from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import MembershipViewSet, WorkspaceViewSet
from issues.views import SavedViewViewSet
from projects.views import InitiativeViewSet

router = DefaultRouter()
router.register('', WorkspaceViewSet, basename='workspace')
router.register('memberships', MembershipViewSet, basename='membership')

urlpatterns = [
    # Explicit saved-views paths — must appear BEFORE the catch-all router.urls
    # so WorkspaceViewSet's '' registration does not shadow them.
    path(
        '<slug:workspace_slug>/views/',
        SavedViewViewSet.as_view({'get': 'list', 'post': 'create'}),
        name='saved-views-list',
    ),
    path(
        '<slug:workspace_slug>/views/<uuid:pk>/',
        SavedViewViewSet.as_view({'get': 'retrieve', 'patch': 'partial_update', 'delete': 'destroy'}),
        name='saved-views-detail',
    ),
    path(
        '<slug:workspace_slug>/views/<uuid:pk>/issues/',
        SavedViewViewSet.as_view({'get': 'issues'}),
        name='saved-views-issues',
    ),
    path(
        '<slug:workspace_slug>/views/<uuid:pk>/star/',
        SavedViewViewSet.as_view({'post': 'star'}),
        name='saved-views-star',
    ),
    path(
        '<slug:workspace_slug>/views/<uuid:pk>/unstar/',
        SavedViewViewSet.as_view({'post': 'unstar'}),
        name='saved-views-unstar',
    ),
    path(
        '<slug:workspace_slug>/initiatives/',
        InitiativeViewSet.as_view({'get': 'list', 'post': 'create'}),
        name='initiatives-list',
    ),
    path(
        '<slug:workspace_slug>/initiatives/<uuid:pk>/',
        InitiativeViewSet.as_view({'get': 'retrieve', 'patch': 'partial_update', 'delete': 'destroy'}),
        name='initiatives-detail',
    ),
    path('', include(router.urls)),
]
