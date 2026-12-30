from celery import shared_task
from .models import SchedulerHeartbeat


@shared_task
def heartbeat():
    SchedulerHeartbeat.objects.update_or_create(pk=1,defaults={})
