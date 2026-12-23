from secrets import token_urlsafe
from typing import Self

from django.contrib.auth.models import User
from django.contrib.gis.db import models
from django.contrib.gis.measure import D
from django.db import connection
from django.db.models import OuterRef, Q, Subquery
from django.utils import timezone
from enumfields import EnumField

from linker.config.constants import EventDay
from linker.map.models import Basis, Fiche, ForbiddenArea, PickupPoint, Tocht, Weide
from linker.people.constants import Direction, MemberType
from linker.tracing.constants import FICHE_MAX_DISTANCE, GEBIED_MAX_DISTANCE, TOCHT_MAX_DISTANCE, WEIDE_MAX_DISTANCE
from linker.trackers.models import Position, Tracker


def _default_tracker_token() -> str:
    return token_urlsafe(32)


class LocationQuerySet[M: models.Model](models.QuerySet[M]):
    def with_last_position_point(self) -> Self:
        raise NotImplementedError

    def with_last_location(self) -> Self:
        return self.with_last_position_point().annotate(
            fiche=Subquery(
                Fiche.objects.filter(
                    point__distance_lte=(OuterRef('last_position_point'), D(m=FICHE_MAX_DISTANCE))
                ).values('pk')[:1]
            ),
            nearest_tocht=Subquery(
                Tocht.objects.filter(
                    route__distance_lte=(OuterRef('last_position_point'), D(m=TOCHT_MAX_DISTANCE))
                ).values('pk')[:1]
            ),
            weide=Subquery(
                Weide.objects.filter(
                    polygon__distance_lte=(OuterRef('last_position_point'), D(m=WEIDE_MAX_DISTANCE))
                ).values('pk')[:1]
            ),
            basis=Subquery(
                Basis.objects.filter(
                    point__distance_lte=(OuterRef('last_position_point'), D(m=WEIDE_MAX_DISTANCE))
                ).values('pk')[:1]
            ),
            forbidden_area=Subquery(
                ForbiddenArea.objects.filter(area__contains=OuterRef('last_position_point')).values('pk')[:1]
            ),
        )


class ContactPerson(models.Model):
    name = models.CharField(max_length=100)
    phone_number = models.CharField(max_length=13, blank=True, null=True)
    email_address = models.CharField(max_length=100, blank=True, null=True)
    is_favorite = models.BooleanField(default=False)

    team = models.ForeignKey('Team', on_delete=models.CASCADE, related_name='contact_persons')

    def __str__(self) -> str:
        return f'{self.team.direction.value}{self.team.number:02d} {self.name}'


class OrganizationMemberQuerySet(LocationQuerySet['OrganizationMember']):
    def with_last_position_point(self) -> Self:
        return self.annotate(
            last_position_point=Subquery(
                Position.objects.filter(organization_member=OuterRef('pk')).order_by('-timestamp').values('point')[:1]
            ),
        )

    def with_last_position_timestamp(self) -> Self:
        return self.annotate(
            last_position_timestamp=Subquery(
                Position.objects.filter(organization_member=OuterRef('pk'))
                .order_by('-timestamp')
                .values('timestamp')[:1]
            )
        )

    def with_last_position_source(self) -> Self:
        return self.annotate(
            last_position_source=Subquery(
                Position.objects.filter(organization_member=OuterRef('pk')).order_by('-timestamp').values('source')[:1]
            )
        )


class OrganizationMember(models.Model):
    tracker = models.OneToOneField(Tracker, on_delete=models.SET_NULL, blank=True, null=True)
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=5, help_text='De letters die op de kaart verschijnen')
    phone_number = models.CharField(max_length=13, blank=True)
    member_type = EnumField(MemberType, max_length=13)
    tracker_token = models.CharField(max_length=64, unique=True, default=_default_tracker_token)

    objects = OrganizationMemberQuerySet.as_manager()

    def __str__(self) -> str:
        return f'{self.member_type.value.title()} - {self.name}'

    def get_track_geojson(self) -> str:
        tocht_centroid = Tocht.centroid()
        tocht_centroid_ewkb = tocht_centroid.hexewkb.decode('utf-8') if tocht_centroid else None
        with connection.cursor() as cursor:
            cursor.execute(
                """SELECT ST_AsGeoJSON(ST_MakeLine(trackers_position.point ORDER BY trackers_position.timestamp))
                FROM trackers_position
                WHERE (
                    trackers_position.organization_member_id = %s
                    AND (%s IS NULL OR ST_DistanceSphere(trackers_position.point, %s::geometry) < %s)
                )""",
                [self.id, tocht_centroid_ewkb, tocht_centroid_ewkb, GEBIED_MAX_DISTANCE],
            )
            row = cursor.fetchone()
        return row[0]  # type: ignore[no-any-return]


class TeamQuerySet(LocationQuerySet['Team']):
    def with_last_position_point(self) -> Self:
        return self.annotate(
            last_position_point=Subquery(
                Position.objects.filter(team=OuterRef('pk')).order_by('-timestamp').values('point')[:1]
            ),
        )

    def with_last_position_timestamp(self) -> Self:
        return self.annotate(
            last_position_timestamp=Subquery(
                Position.objects.filter(team=OuterRef('pk')).order_by('-timestamp').values('timestamp')[:1]
            ),
        )

    def with_last_position_source(self) -> Self:
        return self.annotate(
            last_position_source=Subquery(
                Position.objects.filter(team=OuterRef('pk')).order_by('-timestamp').values('source')[:1]
            )
        )

    def with_last_safety_location(self) -> Self:
        return self.annotate(
            last_safety_location=Subquery(
                TeamSafetyLog.objects.filter(team=OuterRef('pk')).order_by('-created').values('location')[:1]
            ),
            last_safety_location_updated_at=Subquery(
                TeamSafetyLog.objects.filter(team=OuterRef('pk')).order_by('-created').values('created')[:1]
            ),
            last_safety_location_updated_by=Subquery(
                TeamSafetyLog.objects.filter(team=OuterRef('pk'))
                .order_by('-created')
                .values('created_by__username')[:1]
            ),
        )

    def filter_not_safe(self, day: EventDay) -> Self:
        # On sunday a team on a weide is only "maybe" safe:
        # it is safe once it checks in on the slotweide.
        not_safe = Q(last_safety_location='') | Q(last_safety_location__isnull=True)
        if day == EventDay.SUNDAY:
            not_safe |= ~Q(last_safety_location__in=Weide.objects.filter(slotweide=True).values('name'))
        return self.filter(not_safe)


class Team(models.Model):
    direction = EnumField(Direction)
    number = models.PositiveIntegerField(unique=True)
    name = models.CharField(max_length=100)
    chiro = models.CharField(max_length=100)
    tracker = models.OneToOneField(Tracker, on_delete=models.SET_NULL, blank=True, null=True)
    tracker_token = models.CharField(max_length=64, unique=True, default=_default_tracker_token)
    destination = models.PointField(blank=True, null=True, help_text='Waar het team naartoe moet')
    destination_message = models.CharField(max_length=200, blank=True)
    location_sharing_enabled = models.BooleanField(
        default=True, help_text='Het team kan zijn locatie delen via de tracker-pagina'
    )
    pickup_point = models.ForeignKey(
        PickupPoint, blank=True, null=True, on_delete=models.SET_NULL, related_name='teams'
    )
    pickup_assigned_at = models.DateTimeField(blank=True, null=True)
    bus = models.ForeignKey(
        OrganizationMember,
        blank=True,
        null=True,
        on_delete=models.SET_NULL,
        related_name='bus_teams',
        limit_choices_to={'member_type': MemberType.BUS},
    )

    objects = TeamQuerySet.as_manager()

    class Meta:
        permissions = [
            ('view_stats', 'Can view team stats'),
            ('view_all_teams', 'Can view all teams'),
            ('view_team_details', 'Can view team details'),
            ('view_team_number', 'Can view team number'),
            ('board_bus', 'Can mark a team as on the bus'),
            ('manage_tracker_page', 'Can manage the tracker page of a team'),
        ]

    def __str__(self) -> str:
        return f'{self.direction.value}{self.number:02d} {self.name}'

    def get_track_geojson(self) -> str:
        # TODO: team is safe filter
        tocht_centroid = Tocht.centroid()
        tocht_centroid_ewkb = tocht_centroid.hexewkb.decode('utf-8') if tocht_centroid else None
        with connection.cursor() as cursor:
            cursor.execute(
                """SELECT ST_AsGeoJSON(ST_MakeLine(trackers_position.point ORDER BY trackers_position.timestamp))
                FROM trackers_position
                WHERE (
                    trackers_position.team_id = %s
                    AND (%s IS NULL OR ST_DistanceSphere(trackers_position.point, %s::geometry) < %s)
                    AND COALESCE((
                        SELECT location FROM people_teamsafetylog
                        WHERE team_id = %s
                        AND created <= trackers_position.timestamp
                        ORDER BY created DESC
                        LIMIT 1
                    ), '') = ''
                )""",
                [self.id, tocht_centroid_ewkb, tocht_centroid_ewkb, GEBIED_MAX_DISTANCE, self.id],
            )
            row = cursor.fetchone()
        return row[0]  # type: ignore[no-any-return]


class TeamSafetyLog(models.Model):
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name='team_safety_logs')
    created = models.DateTimeField(default=timezone.now)
    created_by = models.ForeignKey(User, blank=True, null=True, on_delete=models.SET_NULL)
    location = models.CharField(max_length=100, blank=True)

    class Meta:
        indexes = [models.Index(fields=['team', '-created'])]

    def __str__(self) -> str:
        return f'{self.team}: {self.location} at {self.created}'


class LoginToken(models.Model):
    token = models.CharField(max_length=64, unique=True, db_index=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='login_tokens')
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return f'LoginToken for {self.user.username}'

    @staticmethod
    def generate_token() -> str:
        return token_urlsafe(32)


class TeamNote(models.Model):
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name='team_notes')
    created = models.DateTimeField(auto_now_add=True)
    text = models.TextField()
    author = models.ForeignKey(User, blank=True, null=True, on_delete=models.SET_NULL)

    def __str__(self) -> str:
        return f'{self.team}: {self.text}'
