from django.contrib.auth.models import User
from django.db import transaction
from django.db.models import Q

from linker.config.constants import SETTING_EVENT_DAY, EventDay
from linker.config.models import Setting
from linker.people.models import Team, TeamSafetyLog


def get_event_day() -> EventDay:
    return EventDay(Setting.get_value_for_key(SETTING_EVENT_DAY, EventDay.SATURDAY))


def set_event_day(day: EventDay) -> None:
    Setting.objects.update_or_create(
        key=SETTING_EVENT_DAY,
        defaults={'value': day, 'description': 'De dag van het weekend: bepaalt wanneer een team safe is.'},
    )


def start_day(day: EventDay, user: User) -> None:
    with transaction.atomic():
        set_event_day(day)
        teams_with_status = Team.objects.with_last_safety_location().exclude(
            Q(last_safety_location='') | Q(last_safety_location__isnull=True)
        )
        TeamSafetyLog.objects.bulk_create(
            TeamSafetyLog(team=team, location='', created_by=user) for team in teams_with_status
        )
