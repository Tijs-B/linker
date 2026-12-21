from typing import Any

from django.utils.timezone import now
from enumfields.drf import EnumField
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework_gis.fields import GeometryField

from linker.people.models import OrganizationMember, Team

from .constants import TRACKER_VOLTAGE_RANGE, PositionSource
from .models import Position, Tracker

PHONE_GPS_TIMESTAMP_TOLERANCE_MINUTES = 5


class PositionSerializer(serializers.ModelSerializer[Position]):
    id = serializers.IntegerField(read_only=True)
    timestamp = serializers.DateTimeField(default=now)
    point = GeometryField(precision=6)
    source = EnumField(PositionSource, default=PositionSource.MANUAL)

    organization_member = serializers.PrimaryKeyRelatedField(
        queryset=OrganizationMember.objects.all(), allow_null=True, required=False
    )
    team = serializers.PrimaryKeyRelatedField(queryset=Team.objects.all(), allow_null=True, required=False)

    def validate(self, data: dict[str, Any]) -> dict[str, Any]:
        if (data.get('organization_member') is not None and data.get('team') is not None) or (
            data.get('team') is None and data.get('organization_member') is None
        ):
            raise serializers.ValidationError('Exactly one of organization_member or team must be provided.')
        return data

    class Meta:
        model = Position
        fields = ['id', 'timestamp', 'point', 'source', 'organization_member', 'team']


class PhoneGpsPositionSerializer(serializers.Serializer[Position]):
    token = serializers.CharField(write_only=True)
    timestamp = serializers.DateTimeField()
    point = GeometryField(precision=6)

    def validate_timestamp(self, value: Any) -> Any:
        delta = abs((now() - value).total_seconds())
        if delta > PHONE_GPS_TIMESTAMP_TOLERANCE_MINUTES * 60:
            raise serializers.ValidationError('Timestamp must be within 5 minutes of now.')
        return value

    def validate(self, data: dict[str, Any]) -> dict[str, Any]:
        token = data['token']
        try:
            team = Team.objects.get(tracker_token=token)
        except Team.DoesNotExist:
            pass
        else:
            if not team.location_sharing_enabled:
                raise PermissionDenied('Location sharing is disabled for this team.')
            data['team'] = team
            return data
        try:
            data['organization_member'] = OrganizationMember.objects.get(tracker_token=token)
            return data
        except OrganizationMember.DoesNotExist:
            pass
        raise serializers.ValidationError({'token': 'Invalid token.'})

    def create(self, validated_data: dict[str, Any]) -> Position:
        return Position.objects.create(
            team=validated_data.get('team'),
            organization_member=validated_data.get('organization_member'),
            timestamp=validated_data['timestamp'],
            point=validated_data['point'],
            source=PositionSource.PHONE_GPS,
        )


class TrackerSerializer(serializers.ModelSerializer[Tracker]):
    is_online = serializers.BooleanField(read_only=True)
    last_log_datetime = serializers.DateTimeField(read_only=True, allow_null=True)
    battery_percentage = serializers.SerializerMethodField()

    def get_battery_percentage(self, obj: Tracker) -> int | None:
        avg_voltage: float | None = getattr(obj, 'avg_voltage', None)
        if avg_voltage is None:
            return None
        v_min, v_max = TRACKER_VOLTAGE_RANGE
        value = round(100 * (avg_voltage - v_min) / (v_max - v_min))
        return min(100, max(0, value))

    class Meta:
        model = Tracker
        fields = [
            'id',
            'tracker_id',
            'tracker_name',
            'is_online',
            'last_log_datetime',
            'battery_percentage',
        ]
        read_only_fields = fields
