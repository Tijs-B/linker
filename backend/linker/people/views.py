from json import loads
from typing import Any

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import Permission, User
from django.contrib.gis.measure import D
from django.db.models import Count, Prefetch
from django.db.models.query import QuerySet
from django.http import HttpRequest, HttpResponse, JsonResponse
from django.utils.timezone import now
from django.views import View
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import BaseSerializer, Serializer

from linker.config.event import get_event_day
from linker.map.models import Tocht
from linker.tracing.constants import GEBIED_MAX_DISTANCE
from linker.trackers.models import Position
from linker.trackers.permissions import CanViewPositions

from .constants import BUS_LOCATION
from .models import ContactPerson, LoginToken, OrganizationMember, Team, TeamNote
from .permissions import CanBoardBus, CanManageTrackerPage
from .serializers import (
    BasicTeamSerializer,
    BoardBusSerializer,
    ContactPersonSerializer,
    OrganizationMemberSerializer,
    TeamNoteSerializer,
    TeamSafetyLogSerializer,
    TeamSerializer,
    TeamTrackerPageSerializer,
    TeamWithNumberSerializer,
)


def positions_response(queryset: QuerySet[Position]) -> HttpResponse:
    tocht_centroid = Tocht.centroid()
    queryset = queryset.filter(point__distance_lt=(tocht_centroid, D(m=GEBIED_MAX_DISTANCE)))
    queryset = queryset.order_by('timestamp')

    response = '['
    for item in queryset.values('id', 'timestamp', 'point', 'source', 'team_id', 'organization_member_id'):
        team_id = item['team_id'] if item['team_id'] else 'null'
        organization_member_id = item['organization_member_id'] if item['organization_member_id'] else 'null'
        response += (
            f'{{"id":{item["id"]},"timestamp":"{item["timestamp"].isoformat()}",'
            f'"point":{item["point"].json},"source":"{item["source"].value}",'
            f'"team_id":{team_id}, "organization_member_id":{organization_member_id}}},'
        )
    if response[-1] == ',':
        response = response[:-1]
    response = response + ']'

    return HttpResponse(response, content_type='application/json')


class TeamViewSet(viewsets.ModelViewSet[Team]):
    def get_serializer_class(self) -> type[Serializer[Team]]:
        if self.request.user.has_perm('people.view_team_details') and self.request.user.has_perm(
            'people.view_team_number'
        ):
            return TeamSerializer
        elif self.request.user.has_perm('people.view_team_number'):
            return TeamWithNumberSerializer
        return BasicTeamSerializer

    def get_queryset(self) -> QuerySet[Team]:
        if self.request.user.has_perm('people.view_contactperson'):
            contact_person_inner_queryset = ContactPerson.objects.order_by('-is_favorite', 'name')
        else:
            contact_person_inner_queryset = ContactPerson.objects.none()

        if self.request.user.has_perm('people.view_teamnote'):
            team_note_inner_queryset = TeamNote.objects.order_by('created').select_related('author')
        else:
            team_note_inner_queryset = TeamNote.objects.none()

        queryset = (
            Team.objects.prefetch_related(
                Prefetch('team_notes', queryset=team_note_inner_queryset),
                Prefetch('contact_persons', queryset=contact_person_inner_queryset),
            )
            .with_last_safety_location()
            .with_last_location()
            .with_last_position_timestamp()
            .with_last_position_source()
            .annotate(nb_members=Count('contact_persons', distinct=True))
            .order_by('number')
        )

        if not self.request.user.has_perm('people.view_all_teams'):
            queryset = queryset.filter_not_safe(get_event_day())

        return queryset

    def perform_update(self, serializer: BaseSerializer[Team]) -> None:
        location = serializer.validated_data.pop('last_safety_location', None)
        location_at = serializer.validated_data.pop('last_safety_location_at', None)
        assert serializer.instance is not None
        extra = {}
        if 'pickup_point' in serializer.validated_data:
            pickup_point = serializer.validated_data['pickup_point']
            if pickup_point != serializer.instance.pickup_point:
                extra['pickup_assigned_at'] = now() if pickup_point else None
        team = serializer.save(**extra)
        if location is not None:
            user = self.request.user
            assert isinstance(user, User)
            team.team_safety_logs.create(created_by=user, location=location, created=location_at or now())

    @action(detail=True, methods=['get'], permission_classes=(IsAuthenticated, CanViewPositions))
    def track(self, request: HttpRequest, pk: int | None = None) -> HttpResponse:
        return HttpResponse(self.get_object().get_track_geojson(), content_type='application/geo+json')

    @action(detail=True, methods=['get'], permission_classes=(IsAuthenticated, CanViewPositions))
    def positions(self, request: HttpRequest, pk: int | None = None) -> HttpResponse:
        return positions_response(self.get_object().positions.all())

    @action(
        detail=True,
        methods=['get'],
        url_path='safety-logs',
        permission_classes=(IsAuthenticated, CanViewPositions),
    )
    def safety_logs(self, request: HttpRequest, pk: int | None = None) -> Response:
        logs = self.get_object().team_safety_logs.select_related('created_by').order_by('created')
        return Response(TeamSafetyLogSerializer(logs, many=True).data)

    @action(detail=True, methods=['post'], url_path='board-bus', permission_classes=(IsAuthenticated, CanBoardBus))
    def board_bus(self, request: Request, pk: int | None = None) -> Response:
        serializer = BoardBusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        assert isinstance(user, User)
        self.get_object().team_safety_logs.create(
            created_by=user,
            location=BUS_LOCATION,
            created=serializer.validated_data.get('last_safety_location_at') or now(),
        )
        return Response(status=204)

    @action(detail=True, methods=['post'], url_path='unboard-bus', permission_classes=(IsAuthenticated, CanBoardBus))
    def unboard_bus(self, request: Request, pk: int | None = None) -> Response:
        user = request.user
        assert isinstance(user, User)
        team = self.get_object()
        logs = team.team_safety_logs.order_by('-created')
        latest = logs.first()
        if latest is None or latest.location.strip().lower() != BUS_LOCATION.lower():
            return Response({'detail': 'Dit team zit niet op de bus.'}, status=400)
        previous = logs.exclude(location__iexact=BUS_LOCATION).first()
        team.team_safety_logs.create(created_by=user, location=previous.location if previous else '')
        return Response(status=204)

    @action(
        detail=True,
        methods=['patch'],
        url_path='tracker-page',
        permission_classes=(IsAuthenticated, CanManageTrackerPage),
    )
    def tracker_page(self, request: Request, pk: int | None = None) -> Response:
        serializer = TeamTrackerPageSerializer(self.get_object(), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class OrganizationMemberViewSet(viewsets.ReadOnlyModelViewSet[OrganizationMember]):
    queryset = OrganizationMember.objects.order_by('member_type', 'name')
    serializer_class = OrganizationMemberSerializer

    def get_queryset(self) -> QuerySet[OrganizationMember]:
        return (
            OrganizationMember.objects.order_by('member_type', 'name')
            .with_last_location()
            .with_last_position_timestamp()
            .with_last_position_source()
        )

    @action(detail=True, methods=['get'], permission_classes=(IsAuthenticated, CanViewPositions))
    def track(self, request: HttpRequest, pk: int | None = None) -> HttpResponse:
        return HttpResponse(self.get_object().get_track_geojson(), content_type='application/geo+json')

    @action(detail=True, methods=['get'], permission_classes=(IsAuthenticated, CanViewPositions))
    def positions(self, request: HttpRequest, pk: int | None = None) -> HttpResponse:
        return positions_response(self.get_object().positions.all())


class TeamNoteViewSet(viewsets.ModelViewSet[TeamNote]):
    queryset = TeamNote.objects.all().select_related('author')
    serializer_class = TeamNoteSerializer

    def perform_create(self, serializer: BaseSerializer[TeamNote]) -> None:
        serializer.save(author=self.request.user)


class ContactPersonViewSet(viewsets.ModelViewSet[ContactPerson]):
    queryset = ContactPerson.objects.all()
    serializer_class = ContactPersonSerializer


def get_user_info(request: HttpRequest) -> dict[str, Any]:
    if request.user.is_authenticated:
        if request.user.is_superuser:
            all_permissions = Permission.objects.all()
        else:
            all_permissions = request.user.user_permissions.all() | Permission.objects.filter(group__user=request.user)
        data = {
            'username': request.user.username,
            'permissions': list(all_permissions.values_list('codename', flat=True)),
            'is_staff': request.user.is_staff,
        }
        return data
    else:
        return {'username': None, 'permissions': [], 'is_staff': False}


class LoginView(View):
    def post(self, request: HttpRequest) -> HttpResponse:
        data = loads(request.body)
        username = data.get('username')
        password = data.get('password')
        user = authenticate(request, username=username, password=password)
        if user is not None:
            login(request, user)
            return JsonResponse(get_user_info(request))
        else:
            return HttpResponse(status=401)


class LogoutView(View):
    def post(self, request: HttpRequest) -> HttpResponse:
        logout(request)
        return HttpResponse(status=200)


class TokenLoginView(View):
    def post(self, request: HttpRequest) -> HttpResponse:
        data = loads(request.body)
        token_value = data.get('token')
        if not token_value:
            return HttpResponse(status=400)
        try:
            token = LoginToken.objects.select_related('user').get(token=token_value)
        except LoginToken.DoesNotExist:
            return HttpResponse(status=401)
        login(request, token.user, backend='django.contrib.auth.backends.ModelBackend')
        return JsonResponse(get_user_info(request))


class UserView(View):
    def get(self, request: HttpRequest) -> JsonResponse:
        return JsonResponse(get_user_info(request))
