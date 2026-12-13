from django import forms

from .constants import DAY_LABELS, DAY_RULES, EventDay


class StartDayForm(forms.Form):
    day = forms.ChoiceField(
        label='Dag',
        choices=[(day.value, f'{DAY_LABELS[day]}: {DAY_RULES[day]}') for day in EventDay],
        widget=forms.RadioSelect,
    )
