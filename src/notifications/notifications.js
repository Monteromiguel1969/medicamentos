import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';

/** Canal Android: máxima importancia; intenta sonar incluso con No molestar (según políticas del SO). */
export const CRITICAL_CHANNEL_ID = 'chemist-critical-high';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function ensureCriticalChannel() {
  if (Platform.OS !== 'android') {
    return;
  }
  await Notifications.setNotificationChannelAsync(CRITICAL_CHANNEL_ID, {
    name: 'Medicacion · Alta importancia',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 450, 220, 450],
    enableLights: true,
    enableVibrate: true,
    bypassDnd: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    showBadge: true,
  });
}

export async function requestNotificationPermissions() {
  const settings = await Notifications.getPermissionsAsync();
  if (settings.granted || settings.status === 'granted') {
    return true;
  }
  const req = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: true },
  });
  return req.granted || req.status === 'granted';
}

/**
 * Programa recordatorio diario a la hora indicada.
 * @returns {Promise<string|null>} id de notificación programada
 */
export async function scheduleDailyDoseNotification({
  doseId,
  jugadorNombre,
  medicamentoNombre,
  cantidad,
  hour,
  minute,
}) {
  await ensureCriticalChannel();

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Medicacion',
      body: `${jugadorNombre}: ${medicamentoNombre} (${cantidad})`,
      data: { doseId },
      sound: true,
      priority: Notifications.AndroidNotificationPriority.MAX,
      android: {
        channelId: CRITICAL_CHANNEL_ID,
        priority: Notifications.AndroidNotificationPriority.MAX,
        sticky: false,
      },
    },
    trigger: {
      type: SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: CRITICAL_CHANNEL_ID,
    },
  });
  return id;
}

export async function cancelNotification(identifier) {
  if (!identifier) {
    return;
  }
  try {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  } catch {
    /* ignore */
  }
}

export async function rescheduleDoseAfterConfirm({
  doseId,
  jugadorNombre,
  medicamentoNombre,
  cantidad,
  hour,
  minute,
  previousNotificationId,
}) {
  await cancelNotification(previousNotificationId);
  const newId = await scheduleDailyDoseNotification({
    doseId,
    jugadorNombre,
    medicamentoNombre,
    cantidad,
    hour,
    minute,
  });
  return newId;
}
