from datetime import datetime, timedelta
from typing import Any
from urllib.parse import urlencode

from django.utils.timezone import now
from enumfields.drf import EnumSupportSerializerMixin
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework_gis.fields import GeometryField

from linker.trackers.constants import TRACKER_OFFLINE_MINUTES

from .models import ContactPerson, OrganizationMember, Team, TeamNote, TeamSafetyLog


class LocationSerializerMixin(metaclass=serializers.SerializerMetaclass):
    fiche = serializers.IntegerField(read_only=True, required=False, default=None, allow_null=True)
    weide = serializers.IntegerField(read_only=True, required=False, default=None, allow_null=True)
    tocht = serializers.IntegerField(
        source='nearest_tocht', read_only=True, required=False, default=None, allow_null=True
    )
    basis = serializers.IntegerField(read_only=True, required=False, default=None, allow_null=True)
    forbidden_area = serializers.IntegerField(read_only=True, required=False, default=None, allow_null=True)
    last_position_point = GeometryField(read_only=True, required=False, default=None, allow_null=True)
    last_position_timestamp = serializers.DateTimeField(read_only=True, required=False, default=None, allow_null=True)
    last_position_source = serializers.CharField(read_only=True, required=False, default=None, allow_null=True)
    is_online = serializers.SerializerMethodField()

    def get_is_online(self, obj: Team | OrganizationMember) -> bool:
        last_position_timestamp: datetime | None = getattr(obj, 'last_position_timestamp', None)
        if last_position_timestamp is None:
            return False
        return last_position_timestamp >= now() - timedelta(minutes=TRACKER_OFFLINE_MINUTES)


class ContactPersonSerializer(serializers.ModelSerializer[ContactPerson]):
    class Meta:
        model = ContactPerson
        fields = ['id', 'name', 'phone_number', 'email_address', 'is_favorite', 'team']


class OrganizationMemberSerializer(
    LocationSerializerMixin,
    EnumSupportSerializerMixin,  # type: ignore[misc]
    serializers.ModelSerializer[OrganizationMember],
):
    tracker_url = serializers.SerializerMethodField()

    def get_tracker_url(self, obj: OrganizationMember) -> str | None:
        if not obj.tracker_token:
            return None
        request: Request = self.context['request']
        return request.build_absolute_uri(f'/tracker?{urlencode({"token": obj.tracker_token})}')

    class Meta:
        model = OrganizationMember
        fields = '__all__'


class TeamNoteSerializer(serializers.ModelSerializer[TeamNote]):
    author: serializers.StringRelatedField[TeamNote] = serializers.StringRelatedField(read_only=True)

    class Meta:
        model = TeamNote
        fields = '__all__'


class TeamSafetyLogSerializer(serializers.ModelSerializer[TeamSafetyLog]):
    created_by: serializers.StringRelatedField[TeamSafetyLog] = serializers.StringRelatedField(read_only=True)

    class Meta:
        model = TeamSafetyLog
        fields = ['id', 'created', 'created_by', 'location']


class TeamTrackerPageSerializer(serializers.ModelSerializer[Team]):
    destination = GeometryField(precision=6, allow_null=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        destination = attrs.get('destination', self.instance.destination if self.instance else None)
        if destination is None:
            attrs['destination_message'] = ''
        return attrs

    class Meta:
        model = Team
        fields = ['destination', 'destination_message', 'location_sharing_enabled']


class SafetyLocationAtSerializerMixin(metaclass=serializers.SerializerMetaclass):
    # Offline changes are replayed later; the log keeps the time the user made the change.
    last_safety_location_at = serializers.DateTimeField(write_only=True, required=False)

    def validate_last_safety_location_at(self, value: datetime) -> datetime:
        if value > now() + timedelta(minutes=1):
            raise serializers.ValidationError('Tijdstip ligt in de toekomst.')
        if value < now() - timedelta(hours=24):
            raise serializers.ValidationError('Tijdstip ligt meer dan 24 uur in het verleden.')
        return value


class BoardBusSerializer(SafetyLocationAtSerializerMixin, serializers.Serializer[None]):
    pass


class BasicTeamSerializer(
    SafetyLocationAtSerializerMixin,
    LocationSerializerMixin,
    EnumSupportSerializerMixin,  # type: ignore[misc]
    serializers.ModelSerializer[Team],
):
    name = serializers.SerializerMethodField('return_empty')
    chiro = serializers.SerializerMethodField('return_empty')
    code = serializers.SerializerMethodField('return_empty')
    last_safety_location = serializers.CharField(required=False, default=None, allow_null=True, allow_blank=True)
    last_safety_location_updated_at = serializers.DateTimeField(
        read_only=True, required=False, default=None, allow_null=True
    )
    last_safety_location_updated_by = serializers.CharField(
        read_only=True, required=False, default=None, allow_null=True
    )
    nb_members = serializers.IntegerField(read_only=True)

    tracker_url = serializers.SerializerMethodField()

    def return_empty(self, obj: Team) -> str:
        return ''

    def get_tracker_url(self, obj: Team) -> None:
        return None

    class Meta:
        model = Team
        read_only_fields = ['destination', 'destination_message', 'location_sharing_enabled']
        fields = [
            'id',
            'direction',
            'number',
            'name',
            'chiro',
            'tracker',
            'contact_persons',
            'team_notes',
            'last_safety_location',
            'last_safety_location_updated_at',
            'last_safety_location_updated_by',
            'last_safety_location_at',
            'code',
            'fiche',
            'weide',
            'tocht',
            'basis',
            'forbidden_area',
            'last_position_point',
            'last_position_timestamp',
            'last_position_source',
            'nb_members',
            'pickup_point',
            'pickup_assigned_at',
            'bus',
            'is_online',
            'tracker_url',
            'destination',
            'destination_message',
            'location_sharing_enabled',
        ]
        read_only_fields = ['pickup_assigned_at']


class TeamWithNumberSerializer(
    SafetyLocationAtSerializerMixin,
    LocationSerializerMixin,
    EnumSupportSerializerMixin,  # type: ignore[misc]
    serializers.ModelSerializer[Team],
):
    name = serializers.SerializerMethodField('return_empty')
    chiro = serializers.SerializerMethodField('return_empty')
    code = serializers.SerializerMethodField('get_code')
    last_safety_location = serializers.CharField(required=False, default=None, allow_null=True, allow_blank=True)
    last_safety_location_updated_at = serializers.DateTimeField(
        read_only=True, required=False, default=None, allow_null=True
    )
    last_safety_location_updated_by = serializers.CharField(
        read_only=True, required=False, default=None, allow_null=True
    )
    nb_members = serializers.IntegerField(read_only=True)
    tracker_url = serializers.SerializerMethodField()

    def return_empty(self, obj: Team) -> str:
        return ''

    def get_code(self, obj: Team) -> str:
        return f'{obj.number:02d}'

    def get_tracker_url(self, obj: Team) -> str | None:
        if not obj.tracker_token:
            return None
        request: Request = self.context['request']
        return request.build_absolute_uri(f'/tracker?{urlencode({"token": obj.tracker_token})}')

    class Meta:
        model = Team
        read_only_fields = ['destination', 'destination_message', 'location_sharing_enabled']
        fields = [
            'id',
            'direction',
            'number',
            'name',
            'chiro',
            'tracker',
            'contact_persons',
            'team_notes',
            'last_safety_location',
            'last_safety_location_updated_at',
            'last_safety_location_updated_by',
            'last_safety_location_at',
            'code',
            'fiche',
            'weide',
            'tocht',
            'basis',
            'forbidden_area',
            'last_position_point',
            'last_position_timestamp',
            'last_position_source',
            'nb_members',
            'pickup_point',
            'pickup_assigned_at',
            'bus',
            'is_online',
            'tracker_url',
            'destination',
            'destination_message',
            'location_sharing_enabled',
        ]
        read_only_fields = ['pickup_assigned_at']


class TeamSerializer(
    SafetyLocationAtSerializerMixin,
    LocationSerializerMixin,
    EnumSupportSerializerMixin,  # type: ignore[misc]
    serializers.ModelSerializer[Team],
):
    contact_persons = ContactPersonSerializer(many=True)
    team_notes = TeamNoteSerializer(many=True)
    code = serializers.SerializerMethodField('get_code')
    last_safety_location = serializers.CharField(required=False, default=None, allow_null=True, allow_blank=True)
    last_safety_location_updated_at = serializers.DateTimeField(
        read_only=True, required=False, default=None, allow_null=True
    )
    last_safety_location_updated_by = serializers.CharField(
        read_only=True, required=False, default=None, allow_null=True
    )
    nb_members = serializers.IntegerField(read_only=True)
    tracker_url = serializers.SerializerMethodField()

    def get_code(self, obj: Team) -> str:
        return f'{obj.number:02d}'

    def get_tracker_url(self, obj: Team) -> str | None:
        if not obj.tracker_token:
            return None
        request: Request = self.context['request']
        return request.build_absolute_uri(f'/tracker?{urlencode({"token": obj.tracker_token})}')

    class Meta:
        model = Team
        fields = [
            'id',
            'direction',
            'number',
            'name',
            'chiro',
            'tracker',
            'contact_persons',
            'team_notes',
            'last_safety_location',
            'last_safety_location_updated_at',
            'last_safety_location_updated_by',
            'last_safety_location_at',
            'code',
            'fiche',
            'weide',
            'tocht',
            'basis',
            'forbidden_area',
            'last_position_point',
            'last_position_timestamp',
            'last_position_source',
            'nb_members',
            'pickup_point',
            'pickup_assigned_at',
            'bus',
            'is_online',
            'tracker_url',
            'destination',
            'destination_message',
            'location_sharing_enabled',
        ]
        read_only_fields = [
            'last_safety_location_updated_at',
            'last_safety_location_updated_by',
            'pickup_assigned_at',
            'destination',
            'destination_message',
            'location_sharing_enabled',
        ]
