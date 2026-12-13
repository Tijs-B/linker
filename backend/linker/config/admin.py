from django.contrib import admin, messages
from django.contrib.auth.models import User
from django.core.exceptions import PermissionDenied
from django.http import HttpRequest, HttpResponse
from django.shortcuts import redirect
from django.template.response import TemplateResponse
from django.urls import URLPattern, path

from .constants import DAY_LABELS, EventDay
from .event import get_event_day, start_day
from .forms import StartDayForm
from .models import Setting, Switch


@admin.register(Switch)
class SwitchAdmin(admin.ModelAdmin[Switch]):
    list_display = ('name', 'active', 'description')


@admin.register(Setting)
class SettingAdmin(admin.ModelAdmin[Setting]):
    list_display = ('key', 'value', 'description')

    def get_urls(self) -> list[URLPattern]:
        return [
            path('start-day/', self.admin_site.admin_view(self.start_day_view), name='config_setting_start_day')
        ] + super().get_urls()

    def start_day_view(self, request: HttpRequest) -> HttpResponse:
        if not self.has_change_permission(request):
            raise PermissionDenied
        current_day = get_event_day()
        next_day = EventDay.SUNDAY if current_day == EventDay.SATURDAY else EventDay.SATURDAY
        form = StartDayForm(request.POST or None, initial={'day': next_day})
        if form.is_valid():
            day = EventDay(form.cleaned_data['day'])
            user = request.user
            assert isinstance(user, User)
            start_day(day, user)
            self.message_user(request, f'{DAY_LABELS[day]} is gestart.', messages.SUCCESS)
            return redirect('admin:config_setting_changelist')
        return TemplateResponse(
            request,
            'admin/config/setting/start_day.html',
            {
                **self.admin_site.each_context(request),
                'opts': self.opts,
                'title': 'Nieuwe dag starten',
                'current_day': DAY_LABELS[current_day],
                'form': form,
            },
        )
