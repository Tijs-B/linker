from base64 import b64encode
from logging import getLogger
from typing import TYPE_CHECKING

import requests
from django.utils.timezone import localtime

from linker.config.models import Setting
from linker.people.models import OrganizationMember, Team
from linker.tracing.constants import SETTING_NTFY_TOKEN, SETTING_NTFY_URL, NotificationType

if TYPE_CHECKING:
    # Only for type hints: Notification itself imports this module to send to ntfy.
    from linker.tracing.models import Notification

logger = getLogger(__name__)

NTFY_TIMEOUT_SECONDS = 5

NTFY_LABELS_AND_TAGS = {
    NotificationType.TRACKER_OFFLINE: ('Tracker offline', 'satellite'),
    NotificationType.TRACKER_FAR_AWAY: ("Van 't padje", 'world_map'),
    NotificationType.TRACKER_SOS: ('SOS', 'sos'),
    NotificationType.TRACKER_LOW_BATTERY: ('Batterij bijna leeg', 'battery'),
    NotificationType.TRACKER_IN_FORBIDDEN_AREA: ('In verboden gebied', 'no_entry'),
}


def describe_owner(notification: Notification) -> str:
    team = notification.team
    if team is None and notification.tracker_id is not None:
        team = Team.objects.filter(tracker_id=notification.tracker_id).first()
    if team is not None:
        return f'G{team.number:02d} {team.name}'
    if notification.tracker_id is None:
        return ''
    if member := OrganizationMember.objects.filter(tracker_id=notification.tracker_id).first():
        return f'{member.code} {member.name}'
    return str(notification.tracker)


def encode_header(value: str) -> str:
    # HTTP headers are latin-1; ntfy decodes RFC 2047 encoded words to support any UTF-8 name.
    return value if value.isascii() else f'=?UTF-8?B?{b64encode(value.encode()).decode()}?='


def send_to_ntfy(notification: Notification) -> None:
    url = Setting.get_value_for_key(SETTING_NTFY_URL, '')
    if not url:
        return

    label, tag = NTFY_LABELS_AND_TAGS[notification.notification_type]
    owner = describe_owner(notification)
    headers = {
        'Title': encode_header(f'{label}: {owner}' if owner else label),
        'Priority': 'urgent' if notification.notification_type == NotificationType.TRACKER_SOS else 'high',
        'Tags': tag,
    }
    if token := Setting.get_value_for_key(SETTING_NTFY_TOKEN, ''):
        headers['Authorization'] = f'Bearer {token}'
    body = f'{label} om {localtime(notification.sent):%H:%M}'

    try:
        response = requests.post(url, data=body.encode(), headers=headers, timeout=NTFY_TIMEOUT_SECONDS)
        response.raise_for_status()
    except requests.RequestException:
        logger.exception('Could not send notification %s to ntfy', notification.pk)
