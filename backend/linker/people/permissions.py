from logging import getLogger

from django.http.request import HttpRequest
from django.views.generic.base import View
from rest_framework import permissions

logger = getLogger(__name__)


class CanBoardBus(permissions.BasePermission):
    def has_permission(self, request: HttpRequest, view: View) -> bool:
        return request.user.has_perm('people.board_bus')


class CanViewStats(permissions.BasePermission):
    def has_permission(self, request: HttpRequest, view: View) -> bool:
        if not request.user:
            return False
        return request.user.has_perm('people.view_stats')


class CanManageTrackerPage(permissions.BasePermission):
    def has_permission(self, request: HttpRequest, view: View) -> bool:
        if not request.user:
            return False
        return request.user.has_perm('people.manage_tracker_page')
