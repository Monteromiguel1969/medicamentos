import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  Snackbar,
  Text,
} from 'react-native-paper';
import { buildCsvExport, confirmarToma, getTomasDelDia } from '../database/database';
import { shareChemistCsv } from '../utils/exportCsv';
import { openWhatsAppReminder } from '../utils/whatsapp';

export default function DashboardScreen() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const rows = await getTomasDelDia();
      setItems(rows);
    } catch (e) {
      setMsg(e?.message || 'Error al cargar datos');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  const onConfirm = async (row) => {
    setBusyId(row.dosis_id);
    try {
      await confirmarToma(row.dosis_id);
      await load();
    } catch (e) {
      setMsg(e?.message || 'No se pudo confirmar');
    } finally {
      setBusyId(null);
    }
  };

  const onExport = async () => {
    try {
      const csv = await buildCsvExport();
      await shareChemistCsv(csv);
    } catch (e) {
      setMsg(e?.message || 'Error al exportar');
    }
  };

  if (loading && !refreshing) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator animating size="large" />
        <Text style={styles.muted}>Cargando agenda…</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#00e676" />}
      >
        <View style={styles.headerRow}>
          <Text variant="titleMedium" style={styles.sub}>
            Tomas programadas · hoy
          </Text>
          <IconButton icon="database-export" iconColor="#00e676" onPress={onExport} accessibilityLabel="Exportar CSV" />
        </View>

        {items.length === 0 ? (
          <Card style={styles.card} mode="outlined">
            <Card.Content>
              <Text variant="bodyLarge">No hay dosis configuradas.</Text>
              <Text style={styles.muted}>
                En Gestión: jugador → medicamentos → tomas con fechas de viaje. Solo se muestran tomas vigentes hoy.
              </Text>
            </Card.Content>
          </Card>
        ) : (
          items.map((row) => (
            <Card
              key={String(row.dosis_id)}
              style={[styles.card, row.alertaRoja && styles.cardAlert]}
              mode="outlined"
            >
              <Card.Title
                title={`${row.hora} · ${row.medicamento_nombre}`}
                subtitle={`${row.jugador_nombre}${row.equipo ? ` · ${row.equipo}` : ''}`}
                titleStyle={row.alertaRoja ? styles.titleAlert : undefined}
                subtitleStyle={row.alertaRoja ? styles.titleAlert : undefined}
                right={() =>
                  row.confirmada ? (
                    <Chip compact icon="check" style={styles.chipOk}>
                      Tomado
                    </Chip>
                  ) : row.pasada ? (
                    <Chip compact style={styles.chipBad}>
                      Pendiente
                    </Chip>
                  ) : (
                    <Chip compact style={styles.chipWait}>
                      Próximo
                    </Chip>
                  )
                }
              />
              <Card.Content>
                <Text variant="bodySmall" style={styles.viaje}>
                  Viaje: {row.fecha_inicio}
                  {row.fecha_fin ? ` → ${row.fecha_fin}` : ' → sin fecha fin'}
                </Text>
                <Text variant="bodySmall" style={styles.muted}>
                  Cantidad: {row.cantidad}
                </Text>
                {row.medicamento_desc ? (
                  <Text variant="bodySmall" style={styles.muted}>
                    {row.medicamento_desc}
                  </Text>
                ) : null}
              </Card.Content>
              <Divider />
              <Card.Actions style={styles.actions}>
                <Button
                  mode="contained"
                  onPress={() => onConfirm(row)}
                  loading={busyId === row.dosis_id}
                  disabled={row.confirmada || busyId != null}
                  buttonColor={row.confirmada ? '#2e7d32' : '#00e676'}
                  textColor="#00150c"
                >
                  CONFIRMAR
                </Button>
                <Button
                  mode="outlined"
                  onPress={() =>
                    openWhatsAppReminder(row.telefono, row.jugador_nombre, row.medicamento_nombre)
                  }
                  textColor="#25d366"
                  style={styles.waBtn}
                >
                  WHATSAPP
                </Button>
              </Card.Actions>
            </Card>
          ))
        )}
      </ScrollView>

      <Snackbar visible={!!msg} onDismiss={() => setMsg(null)} duration={4000}>
        {msg}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sub: { color: '#9fb0c3', flex: 1 },
  viaje: { color: '#40c4ff', marginTop: 2, marginBottom: 4 },
  muted: { color: '#9fb0c3', marginTop: 4 },
  card: { marginBottom: 12, backgroundColor: '#151b24' },
  cardAlert: {
    borderColor: '#c62828',
    borderWidth: 1,
    backgroundColor: '#2a1214',
  },
  titleAlert: { color: '#ff8a80' },
  chipOk: { backgroundColor: '#1b5e20' },
  chipBad: { backgroundColor: '#b71c1c' },
  chipWait: { backgroundColor: '#37474f' },
  actions: { flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
  waBtn: { borderColor: '#25d366' },
});
