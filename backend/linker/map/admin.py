from django.contrib.gis import admin

from .models import Basis, Fiche, ForbiddenArea, MapNote, PickupPoint, Tocht, Weide, Zijweg

admin.site.register(Zijweg, admin.GISModelAdmin)
admin.site.register(Basis, admin.GISModelAdmin)
admin.site.register(PickupPoint, admin.GISModelAdmin)


@admin.register(Tocht)
class TochtAdmin(admin.GISModelAdmin[Tocht]):
    ordering = ('order',)


@admin.register(MapNote)
class MapNoteAdmin(admin.GISModelAdmin[MapNote]):
    readonly_fields = ('created', 'updated', 'author')
    search_fields = ('content',)
    list_display = ('__str__', 'created', 'author')


@admin.register(ForbiddenArea)
class ForbiddenAreaAdmin(admin.GISModelAdmin[ForbiddenArea]):
    search_fields = ('description',)
    list_display = ('__str__', 'route_allowed')


@admin.register(Fiche)
class FicheAdmin(admin.GISModelAdmin[Fiche]):
    ordering = ('tocht__order', 'order')


@admin.register(Weide)
class WeideAdmin(admin.GISModelAdmin[Weide]):
    ordering = ('identifier',)
