from dataclasses import dataclass
from datetime import date, datetime
from math import asin, cos, radians, sin, sqrt
from typing import Any

from django.db import connection
from django.db.models import Min
from django.utils import timezone

from linker.config.constants import EventDay
from linker.config.event import get_event_day
from linker.map.models import Fiche, Weide
from linker.people.models import Team, TeamSafetyLog
from linker.tracing.constants import SKIP_BASIS_DISTANCE
from linker.tracing.models import CheckpointLog
from linker.tracing.stats import calculate_stats

EARTH_RADIUS_METERS = 6_371_000
NB_NOMINEES = 3

# One position per bucket: the trackers send a position every 5 seconds, and the APIs duplicate them.
RESAMPLE_SECONDS = 20
# Shorter steps are GPS jitter around a team standing still.
MIN_STEP_METERS = 30
# Faster steps are GPS spikes or a team in a car.
MAX_WALKING_SPEED_MPS = 12 / 3.6

# Positions while the team is unsafe (walking), outside the weides and away from the basis where the trackers are
# charged. Epochs instead of datetimes because parsing hundreds of thousands of datetimes is slow.
WALKING_POSITIONS_SQL = """
WITH walking_periods AS (
    SELECT id, team_id, location, created, LEAD(created) OVER (PARTITION BY team_id ORDER BY created) AS until
    FROM people_teamsafetylog
)
SELECT DISTINCT ON (p.team_id, s.id, FLOOR(EXTRACT(EPOCH FROM p.timestamp) / %(resample)s))
    p.team_id, s.id, EXTRACT(EPOCH FROM p.timestamp)::float, ST_X(p.point), ST_Y(p.point)
FROM trackers_position p
JOIN walking_periods s ON s.team_id = p.team_id
    AND s.location = ''
    AND p.timestamp >= s.created
    AND (s.until IS NULL OR p.timestamp < s.until)
WHERE NOT EXISTS (
    SELECT 1 FROM map_basis b WHERE ST_DWithin(p.point::geography, b.point::geography, %(basis_distance)s)
) AND NOT EXISTS (
    SELECT 1 FROM map_weide w WHERE ST_Intersects(w.polygon, p.point)
)
ORDER BY p.team_id, s.id, FLOOR(EXTRACT(EPOCH FROM p.timestamp) / %(resample)s), p.timestamp
"""


@dataclass
class WalkingDay:
    meters: float
    start: float
    end: float


def haversine(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    lon1, lat1, lon2, lat2 = map(radians, (lon1, lat1, lon2, lat2))
    a = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_METERS * asin(sqrt(a))


def calculate_walking_days() -> dict[int, dict[date, WalkingDay]]:
    with connection.cursor() as cursor:
        cursor.execute(WALKING_POSITIONS_SQL, {'resample': RESAMPLE_SECONDS, 'basis_distance': SKIP_BASIS_DISTANCE})
        rows = cursor.fetchall()

    current_timezone = timezone.get_current_timezone()
    walking_days: dict[int, dict[date, WalkingDay]] = {}
    anchor_period = None
    anchor_timestamp = anchor_lon = anchor_lat = 0.0
    for team_id, period, timestamp, lon, lat in rows:
        if period != anchor_period:
            anchor_period, anchor_timestamp, anchor_lon, anchor_lat = period, timestamp, lon, lat
            continue
        meters = haversine(anchor_lon, anchor_lat, lon, lat)
        if meters < MIN_STEP_METERS:
            continue
        step_start = anchor_timestamp
        anchor_timestamp, anchor_lon, anchor_lat = timestamp, lon, lat
        if meters / (timestamp - step_start) > MAX_WALKING_SPEED_MPS:
            continue
        day = datetime.fromtimestamp(timestamp, current_timezone).date()
        team_days = walking_days.setdefault(team_id, {})
        if walking_day := team_days.get(day):
            walking_day.meters += meters
            walking_day.end = timestamp
        else:
            team_days[day] = WalkingDay(meters=meters, start=step_start, end=timestamp)
    return walking_days


def nominate(values: dict[int, dict[str, Any]], reverse: bool = False) -> list[dict[str, Any]]:
    best = sorted(values.items(), key=lambda item: item[1]['value'], reverse=reverse)[:NB_NOMINEES]
    return [{'team': team, **value} for team, value in best]


def calculate_awards() -> list[dict[str, Any]]:
    walking_days = calculate_walking_days()
    km_per_team = {
        team: {'value': round(sum(day.meters for day in days.values()) / 1000, 1)}
        for team, days in walking_days.items()
    }
    longest_day_per_team = {}
    for team, days in walking_days.items():
        walking_date, day = max(days.items(), key=lambda item: item[1].end - item[1].start)
        longest_day_per_team[team] = {'value': round(day.end - day.start), 'date': walking_date}

    visited_fiches: dict[int, set[int]] = {}
    for team_id, fiche_id in CheckpointLog.objects.values_list('team', 'fiche').distinct():
        visited_fiches.setdefault(team_id, set()).add(fiche_id)
    fiches_per_team = {team: {'value': len(fiches)} for team, fiches in visited_fiches.items()}
    fiches_per_tocht: dict[int, set[int]] = {}
    for tocht_id, fiche_id in Fiche.objects.values_list('tocht', 'id'):
        fiches_per_tocht.setdefault(tocht_id, set()).add(fiche_id)

    stats = calculate_stats()
    directions = {team.id: team.direction.value for team in Team.objects.only('direction')}
    fastest_tocht_per_team = {}
    for team_id, team_stats in stats['teams'].items():
        direction = directions[team_id]
        # Relative to the median of the direction, as the tochten differ in length and red and blue walk them in
        # opposite directions.
        tochten = [
            {
                'value': round(duration / median, 2),
                'tocht': tocht,
                'duration': round(duration),
                'median': median,
            }
            for tocht, duration in team_stats['fullTochten'].items()
            # Teams that skipped fiches took a shortcut.
            if fiches_per_tocht[tocht] <= visited_fiches.get(team_id, set())
            and (median := stats['fullTochten'][tocht][direction]['median'])
        ]
        if tochten:
            fastest_tocht_per_team[team_id] = min(tochten, key=lambda tocht: tocht['value'])

    awards = [
        {'award': 'most_km', 'nominees': nominate(km_per_team, reverse=True)},
        {'award': 'fewest_km', 'nominees': nominate(km_per_team)},
        {'award': 'most_fiches', 'nominees': nominate(fiches_per_team, reverse=True)},
        {'award': 'fastest_tocht', 'nominees': nominate(fastest_tocht_per_team)},
        {'award': 'longest_day', 'nominees': nominate(longest_day_per_team, reverse=True)},
    ]

    if get_event_day() == EventDay.SUNDAY:
        slotweide_logs = TeamSafetyLog.objects.filter(location__in=Weide.objects.filter(slotweide=True).values('name'))
        if last_log := slotweide_logs.order_by('-created').first():
            sunday = timezone.localdate(last_log.created)
            arrivals = {
                row['team']: {'value': row['arrived']}
                for row in slotweide_logs.filter(created__date=sunday).values('team').annotate(arrived=Min('created'))
            }
            awards += [
                {'award': 'first_on_slotweide', 'nominees': nominate(arrivals)},
                {'award': 'last_on_slotweide', 'nominees': nominate(arrivals, reverse=True)},
            ]

    return awards
