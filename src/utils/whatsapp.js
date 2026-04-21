import { Alert, Linking } from 'react-native';

export async function openWhatsAppReminder(telefono, nombreJugador, medicamentoNombre) {
  const digits = String(telefono || '').replace(/\D/g, '');
  if (!digits) {
    Alert.alert('Medicacion', 'El teléfono del jugador no es válido (incluye prefijo, p. ej. +34…).');
    return;
  }
  const msg = `Hola ${nombreJugador}, es hora de tu ${medicamentoNombre}. Confírmame cuando lo tomes.`;
  const url = `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Medicacion', 'No se pudo abrir WhatsApp.');
  }
}
