from enum import StrEnum

SETTING_EVENT_DAY = 'event_day'


class EventDay(StrEnum):
    SATURDAY = 'saturday'
    SUNDAY = 'sunday'


DAY_LABELS = {
    EventDay.SATURDAY: 'Zaterdag',
    EventDay.SUNDAY: 'Zondag',
}

DAY_RULES = {
    EventDay.SATURDAY: 'Een team op een weide is safe.',
    EventDay.SUNDAY: 'Een team op een weide is maybe. Een team is pas safe als het ingecheckt is op de slotweide.',
}
