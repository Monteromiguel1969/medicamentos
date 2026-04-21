import { EncodingType, cacheDirectory, writeAsStringAsync } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

export async function shareChemistCsv(csvText) {
  if (!cacheDirectory) {
    throw new Error('Caché no disponible');
  }
  const path = `${cacheDirectory}chemist_time_reporte.csv`;
  await writeAsStringAsync(path, csvText, { encoding: EncodingType.UTF8 });
  const can = await Sharing.isAvailableAsync();
  if (!can) {
    throw new Error('Compartir no disponible en este dispositivo');
  }
  await Sharing.shareAsync(path, {
    mimeType: 'text/csv',
    dialogTitle: 'Medicacion · Exportar CSV',
    UTI: 'public.comma-separated-values-text',
  });
}
