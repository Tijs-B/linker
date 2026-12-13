from typing import Any, Self

from django.conf import settings
from django.db import models
from django.db.models.constraints import UniqueConstraint
from enumfields import EnumField

from linker.map.models import Fiche
from linker.people.models import Team
from linker.tracing.constants import NotificationType
from linker.tracing.notify import send_to_ntfy
from linker.trackers.models import Tracker


class CheckpointLog(models.Model):
    arrived = models.DateTimeField()
    left = models.DateTimeField(null=True, blank=True)
    fiche = models.ForeignKey(Fiche, on_delete=models.CASCADE)
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name='checkpointlogs')

    def __str__(self) -> str:
        return f'{self.team.direction.value}{self.team.number:02d} on {self.fiche}'


class Notification(models.Model):
    notification_type = EnumField(NotificationType, max_length=255)
    sent = models.DateTimeField(auto_now_add=True)
    tracker = models.ForeignKey(Tracker, on_delete=models.SET_NULL, blank=True, null=True)
    team = models.ForeignKey(Team, on_delete=models.SET_NULL, blank=True, null=True)
    severity = models.IntegerField(default=0)
    resolved = models.DateTimeField(null=True, blank=True)

    def __str__(self) -> str:
        return f'Notification {self.notification_type.value} for {self.tracker}'

    @classmethod
    def create_notification(cls, notification_type: NotificationType, severity: int = 0, **owner: Any) -> Self:
        notification = cls.objects.create(notification_type=notification_type, severity=severity, **owner)
        if severity >= 1:
            send_to_ntfy(notification)
        return notification

    @classmethod
    def open_notification(cls, notification_type: NotificationType, severity: int = 0, **owner: Any) -> None:
        unresolved = cls.objects.filter(notification_type=notification_type, resolved__isnull=True, **owner)
        if not unresolved.exists():
            cls.create_notification(notification_type, severity=severity, **owner)


class ReadNotification(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    notification = models.ForeignKey(Notification, on_delete=models.CASCADE)

    class Meta:
        constraints = [UniqueConstraint(fields=['user', 'notification'], name='unique_user_notification')]

    def __str__(self) -> str:
        return f'{self.notification} ({self.user.username})'
