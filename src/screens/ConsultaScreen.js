import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Card, Divider, List, Menu, SegmentedButtons, Snackbar, Text } from 'react-native-paper';
import { getJugadores, getTomasConsulta } from '../database/database';

export default function ConsultaScreen() {
  const [orden, setOrden] = useState('hora');
  const [jugadores, setJugadores] = useState([]);
  const [filtroJugadorId, setFiltroJugadorId] = useState(null);
  const [rows, setRows] = useState([]);
  const [msg, setMsg] = useState(null);
  const [menuJug, setMenuJug] = useState(false);

  const load = useCallback(async () => {
    try {
      const j = await getJugadores();
      setJugadores(j);
      const data = await getTomasConsulta({
        jugadorId: filtroJugadorId,
        orden: orden === 'hora' ? 'hora' : 'jugador',
      });
      setRows(data);
    } catch (e) {
      setMsg(e?.message || 'Error al cargar');
    }
  }, [filtroJugadorId, orden]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const nombreFiltro =
    filtroJugadorId == null ? 'Todos los jugadores' : jugadores.find((x) => x.id === filtroJugadorId)?.nombre || '—';

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text variant="titleMedium" style={styles.sub}>
          Consulta de tomas
        </Text>
        <Text style={styles.help}>Filtra por jugador y ordena por hora del día o por jugador y medicamento.</Text>

        <Menu
          visible={menuJug}
          onDismiss={() => setMenuJug(false)}
          anchor={
            <Button mode="outlined" onPress={() => setMenuJug(true)} style={styles.menuBtn} icon="filter-variant">
              {nombreFiltro}
            </Button>
          }
        >
          <Menu.Item
            onPress={() => {
              setFiltroJugadorId(null);
              setMenuJug(false);
            }}
            title="Todos los jugadores"
          />
          {jugadores.map((j) => (
            <Menu.Item
              key={j.id}
              onPress={() => {
                setFiltroJugadorId(j.id);
                setMenuJug(false);
              }}
              title={j.nombre}
            />
          ))}
        </Menu>

        <SegmentedButtons
          value={orden}
          onValueChange={setOrden}
          buttons={[
            { value: 'hora', label: 'Por horas' },
            { value: 'jugador', label: 'Por jugador' },
          ]}
          style={styles.seg}
        />

        {rows.length === 0 ? (
          <Card style={styles.card} mode="outlined">
            <Card.Content>
              <Text style={styles.muted}>No hay tomas registradas. Configúralas en Gestión.</Text>
            </Card.Content>
          </Card>
        ) : (
          <Card style={styles.card} mode="outlined">
            {rows.map((r, idx) => (
              <View key={`${r.dosis_id}-${idx}`}>
                <List.Item
                  title={`${r.hora} · ${r.medicamento_nombre}`}
                  description={`${r.jugador_nombre} · ${r.cantidad}\nViaje: ${r.fecha_inicio} → ${r.fecha_fin || 'sin fin'}`}
                  titleNumberOfLines={2}
                  descriptionNumberOfLines={4}
                />
                {idx < rows.length - 1 ? <Divider /> : null}
              </View>
            ))}
          </Card>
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
  scroll: { padding: 16, paddingBottom: 40 },
  sub: { color: '#9fb0c3', marginBottom: 8 },
  help: { color: '#7a8a9e', marginBottom: 12, lineHeight: 20 },
  menuBtn: { marginBottom: 12, alignSelf: 'stretch' },
  seg: { marginBottom: 12 },
  card: { backgroundColor: '#151b24' },
  muted: { color: '#9fb0c3' },
});
