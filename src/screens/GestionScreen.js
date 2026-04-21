import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  Button,
  Card,
  Dialog,
  Divider,
  IconButton,
  List,
  Portal,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';
import {
  addDosis,
  addMedicamento,
  altaJugadorConMedicacionCompleta,
  deleteDosis,
  deleteJugador,
  deleteMedicamento,
  getDosisPorJugador,
  getJugadores,
  getMedicamentosPorJugador,
  purgeAllTripData,
  syncAllScheduledNotifications,
  todayYmdLocal,
} from '../database/database';

const WIZ = {
  JUGADOR: 'jugador',
  MED_DATOS: 'med_datos',
  PREG_MAS_TOMAS: 'preg_mas_tomas',
  TOMA_EXTRA: 'toma_extra',
  PREG_MAS_MEDS: 'preg_mas_meds',
  FECHAS: 'fechas',
};

export default function GestionScreen() {
  const [jugadores, setJugadores] = useState([]);
  const [detalleJugador, setDetalleJugador] = useState(null);
  const [medicamentosJ, setMedicamentosJ] = useState([]);
  const [dosisJ, setDosisJ] = useState([]);
  const [msg, setMsg] = useState(null);

  const [dlgJug, setDlgJug] = useState(false);
  const [dlgMed, setDlgMed] = useState(false);
  const [dlgToma, setDlgToma] = useState(false);

  const [jn, setJn] = useState('');
  const [jt, setJt] = useState('');
  const [je, setJe] = useState('');

  const [wizPhase, setWizPhase] = useState(WIZ.JUGADOR);
  const [wMedN, setWMedN] = useState('');
  const [wMedD, setWMedD] = useState('');
  const [wH1, setWH1] = useState('09:00');
  const [wC1, setWC1] = useState('1');
  const [wExtraH, setWExtraH] = useState('12:00');
  const [wExtraC, setWExtraC] = useState('1');
  const [wCurMed, setWCurMed] = useState(null);
  const [wMedsList, setWMedsList] = useState([]);
  const [wFechaIni, setWFechaIni] = useState(() => todayYmdLocal());
  const [wFechaFin, setWFechaFin] = useState('');

  const [mn, setMn] = useState('');
  const [md, setMd] = useState('');

  const [medParaToma, setMedParaToma] = useState(null);
  const [dh, setDh] = useState('09:00');
  const [dc, setDc] = useState('1');
  const [dIni, setDIni] = useState(todayYmdLocal());
  const [dFin, setDFin] = useState('');

  const loadLista = useCallback(async () => {
    try {
      const j = await getJugadores();
      setJugadores(j);
    } catch (e) {
      setMsg(e?.message || 'Error al cargar');
    }
  }, []);

  const loadDetalle = useCallback(async (jug) => {
    if (!jug) {
      return;
    }
    try {
      const [m, d] = await Promise.all([getMedicamentosPorJugador(jug.id), getDosisPorJugador(jug.id)]);
      setMedicamentosJ(m);
      setDosisJ(d);
    } catch (e) {
      setMsg(e?.message || 'Error al cargar jugador');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        await loadLista();
        if (detalleJugador) {
          await loadDetalle(detalleJugador);
        }
      })();
    }, [detalleJugador?.id, loadLista, loadDetalle]),
  );

  const abrirDetalle = (j) => {
    setDetalleJugador(j);
    loadDetalle(j);
  };

  const volverLista = () => {
    setDetalleJugador(null);
    setMedicamentosJ([]);
    setDosisJ([]);
    loadLista();
  };

  const resetWizardAlta = () => {
    setJn('');
    setJt('');
    setJe('');
    setWizPhase(WIZ.JUGADOR);
    setWMedN('');
    setWMedD('');
    setWH1('09:00');
    setWC1('1');
    setWExtraH('12:00');
    setWExtraC('1');
    setWCurMed(null);
    setWMedsList([]);
    setWFechaIni(todayYmdLocal());
    setWFechaFin('');
  };

  const abrirDialogAltaJugador = () => {
    resetWizardAlta();
    setDlgJug(true);
  };

  const cerrarDialogAlta = () => {
    setDlgJug(false);
    resetWizardAlta();
  };

  const wizContinuarJugador = () => {
    if (!jn.trim() || !jt.trim()) {
      setMsg('Nombre y teléfono son obligatorios.');
      return;
    }
    setWizPhase(WIZ.MED_DATOS);
  };

  const wizContinuarMedDatos = () => {
    if (!wMedN.trim()) {
      setMsg('Indica el nombre del medicamento.');
      return;
    }
    const h1 = (wH1 || '').trim();
    if (!h1) {
      setMsg('Indica la hora de la toma 1 (HH:mm).');
      return;
    }
    setWCurMed({
      nombre: wMedN.trim(),
      descripcion: wMedD.trim(),
      tomas: [{ hora: h1, cantidad: (wC1 || '').trim() || '1' }],
    });
    setWizPhase(WIZ.PREG_MAS_TOMAS);
  };

  const wizSiMasTomas = () => {
    setWExtraH('12:00');
    setWExtraC('1');
    setWizPhase(WIZ.TOMA_EXTRA);
  };

  const wizAnadirTomaExtra = () => {
    const h = (wExtraH || '').trim();
    if (!h) {
      setMsg('Indica la hora (HH:mm).');
      return;
    }
    setWCurMed((prev) => ({
      ...prev,
      tomas: [...prev.tomas, { hora: h, cantidad: (wExtraC || '').trim() || '1' }],
    }));
    setWizPhase(WIZ.PREG_MAS_TOMAS);
  };

  const wizNoMasTomas = () => {
    setWMedsList((list) => [...list, wCurMed]);
    setWCurMed(null);
    setWMedN('');
    setWMedD('');
    setWH1('09:00');
    setWC1('1');
    setWizPhase(WIZ.PREG_MAS_MEDS);
  };

  const wizSiMasMeds = () => {
    setWizPhase(WIZ.MED_DATOS);
  };

  const wizNoMasMeds = () => {
    setWizPhase(WIZ.FECHAS);
  };

  const wizGuardarFinal = async () => {
    const medicamentos = [...wMedsList];
    if (!medicamentos.length) {
      setMsg('No hay medicamentos para guardar.');
      return;
    }
    try {
      const { jugadorId } = await altaJugadorConMedicacionCompleta({
        nombre: jn,
        telefono: jt,
        equipo: je,
        fecha_inicio: wFechaIni,
        fecha_fin: wFechaFin.trim() || null,
        medicamentos,
      });
      cerrarDialogAlta();
      const lista = await getJugadores();
      const j = lista.find((x) => x.id === jugadorId);
      if (j) {
        setDetalleJugador(j);
        await loadDetalle(j);
      }
      await loadLista();
    } catch (e) {
      setMsg(e?.message || 'Error al guardar');
    }
  };

  const tituloWizard = () => {
    switch (wizPhase) {
      case WIZ.JUGADOR:
        return 'Alta · Datos del jugador';
      case WIZ.MED_DATOS:
        return wMedsList.length ? 'Alta · Otro medicamento' : 'Alta · Primer medicamento';
      case WIZ.PREG_MAS_TOMAS:
        return '¿Más tomas?';
      case WIZ.TOMA_EXTRA:
        return `Alta · Toma ${(wCurMed?.tomas?.length || 0) + 1}`;
      case WIZ.PREG_MAS_MEDS:
        return '¿Más medicamentos?';
      case WIZ.FECHAS:
        return 'Alta · Vigencia del viaje';
      default:
        return 'Alta';
    }
  };

  const guardarMedicamento = async () => {
    if (!mn.trim()) {
      setMsg('Nombre del medicamento obligatorio.');
      return;
    }
    if (!detalleJugador) {
      return;
    }
    try {
      await addMedicamento({ nombre: mn, descripcion: md, jugador_id: detalleJugador.id });
      setDlgMed(false);
      setMn('');
      setMd('');
      await loadDetalle(detalleJugador);
    } catch (e) {
      setMsg(e?.message || 'Error');
    }
  };

  const abrirDialogToma = (med) => {
    setMedParaToma(med);
    setDh('09:00');
    setDc('1');
    setDIni(todayYmdLocal());
    setDFin('');
    setDlgToma(true);
  };

  const guardarToma = async () => {
    if (!detalleJugador || !medParaToma) {
      setMsg('Datos incompletos.');
      return;
    }
    try {
      await addDosis({
        jugador_id: detalleJugador.id,
        medicamento_id: medParaToma.id,
        hora: dh,
        cantidad: dc,
        fecha_inicio: dIni,
        fecha_fin: dFin.trim() || null,
      });
      await syncAllScheduledNotifications();
      setDlgToma(false);
      setMedParaToma(null);
      await loadDetalle(detalleJugador);
    } catch (e) {
      setMsg(e?.message || 'Error al guardar toma');
    }
  };

  const askDeleteJug = (j) => {
    Alert.alert('Eliminar jugador', `¿Eliminar a ${j.nombre} y sus medicamentos/tomas?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteJugador(j.id);
            await syncAllScheduledNotifications();
            if (detalleJugador?.id === j.id) {
              volverLista();
            }
            await loadLista();
          } catch (e) {
            setMsg(e?.message || 'Error');
          }
        },
      },
    ]);
  };

  const askDeleteMed = (m) => {
    Alert.alert('Eliminar medicamento', `¿Eliminar ${m.nombre} y sus tomas?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteMedicamento(m.id);
            await syncAllScheduledNotifications();
            await loadDetalle(detalleJugador);
          } catch (e) {
            setMsg(e?.message || 'Error');
          }
        },
      },
    ]);
  };

  const askDeleteDosis = (d) => {
    Alert.alert('Eliminar toma', '¿Quitar este horario y su alarma?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteDosis(d.id);
            await syncAllScheduledNotifications();
            await loadDetalle(detalleJugador);
          } catch (e) {
            setMsg(e?.message || 'Error');
          }
        },
      },
    ]);
  };

  const askPurgeAll = () => {
    Alert.alert(
      'Nuevo viaje',
      'Se borrarán todos los jugadores, medicamentos, tomas e historial. Las alarmas se cancelarán. ¿Continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar todo',
          style: 'destructive',
          onPress: async () => {
            try {
              await purgeAllTripData();
              volverLista();
              await loadLista();
            } catch (e) {
              setMsg(e?.message || 'Error al borrar');
            }
          },
        },
      ],
    );
  };

  const tomasDeMedicamento = (medId) => dosisJ.filter((x) => x.medicamento_id === medId);

  if (detalleJugador) {
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Button mode="text" onPress={volverLista} icon="arrow-left" textColor="#00e676">
            Volver a jugadores
          </Button>
          <Text variant="titleLarge" style={styles.titlePlayer}>
            {detalleJugador.nombre}
          </Text>
          <Text style={styles.muted}>
            {detalleJugador.telefono}
            {detalleJugador.equipo ? ` · ${detalleJugador.equipo}` : ''}
          </Text>
          <Text variant="bodySmall" style={styles.help}>
            Puedes añadir más medicamentos aquí; en cada uno, las tomas del día y las fechas del viaje. Pasada la fecha
            fin no habrá avisos ni en el panel.
          </Text>

          <Button mode="contained-tonal" icon="pill" onPress={() => setDlgMed(true)} style={styles.btnPad}>
            Añadir medicamento
          </Button>

          {medicamentosJ.length === 0 ? (
            <Card style={styles.card} mode="outlined">
              <Card.Content>
                <Text style={styles.muted}>Sin medicamentos. Añade el primero para este jugador.</Text>
              </Card.Content>
            </Card>
          ) : (
            medicamentosJ.map((med) => (
              <Card key={med.id} style={styles.card} mode="outlined">
                <Card.Title
                  title={med.nombre}
                  subtitle={med.descripcion || '—'}
                  right={() => (
                    <View style={styles.rowBtns}>
                      <IconButton icon="plus-circle" iconColor="#00e676" onPress={() => abrirDialogToma(med)} />
                      <IconButton icon="delete" iconColor="#ff8a80" onPress={() => askDeleteMed(med)} />
                    </View>
                  )}
                />
                <Card.Content>
                  <Text variant="labelSmall" style={styles.muted}>
                    Tomas al día
                  </Text>
                  {tomasDeMedicamento(med.id).length === 0 ? (
                    <Text style={styles.muted}>Ninguna toma. Pulsa + para añadir horarios.</Text>
                  ) : (
                    tomasDeMedicamento(med.id).map((d) => (
                      <View key={d.id}>
                        <List.Item
                          title={`${d.hora} · ${d.cantidad}`}
                          description={`${d.fecha_inicio} → ${d.fecha_fin || 'sin fin'}`}
                          right={() => (
                            <IconButton icon="close" size={20} iconColor="#ff8a80" onPress={() => askDeleteDosis(d)} />
                          )}
                        />
                        <Divider />
                      </View>
                    ))
                  )}
                </Card.Content>
              </Card>
            ))
          )}
        </ScrollView>

        <Portal>
          <Dialog visible={dlgMed} onDismiss={() => setDlgMed(false)}>
            <Dialog.Title>Medicamento para {detalleJugador.nombre}</Dialog.Title>
            <Dialog.Content>
              <TextInput label="Nombre" value={mn} onChangeText={setMn} mode="outlined" style={styles.input} />
              <TextInput
                label="Descripción"
                value={md}
                onChangeText={setMd}
                mode="outlined"
                multiline
                style={styles.input}
              />
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => setDlgMed(false)}>Cancelar</Button>
              <Button onPress={guardarMedicamento}>Guardar</Button>
            </Dialog.Actions>
          </Dialog>

          <Dialog visible={dlgToma} onDismiss={() => setDlgToma(false)}>
            <Dialog.Title>Toma — {medParaToma?.nombre}</Dialog.Title>
            <Dialog.ScrollArea style={styles.dialogScroll}>
              <TextInput
                label="Hora (HH:mm)"
                value={dh}
                onChangeText={setDh}
                mode="outlined"
                style={styles.input}
              />
              <TextInput label="Cantidad" value={dc} onChangeText={setDc} mode="outlined" style={styles.input} />
              <TextInput
                label="Fecha inicio viaje (YYYY-MM-DD)"
                value={dIni}
                onChangeText={setDIni}
                mode="outlined"
                style={styles.input}
              />
              <TextInput
                label="Fecha fin viaje (opcional, YYYY-MM-DD)"
                value={dFin}
                onChangeText={setDFin}
                mode="outlined"
                placeholder="Vacío = sin fecha fin"
                style={styles.input}
              />
            </Dialog.ScrollArea>
            <Dialog.Actions>
              <Button onPress={() => setDlgToma(false)}>Cancelar</Button>
              <Button onPress={guardarToma}>Guardar</Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>

        <Snackbar visible={!!msg} onDismiss={() => setMsg(null)} duration={5000}>
          {msg}
        </Snackbar>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text variant="titleMedium" style={styles.sectionTitle}>
          Jugadores del viaje
        </Text>
        <Text style={styles.help}>
          El alta te guía paso a paso: datos del jugador, cada medicamento con su primera toma, luego si hay más tomas,
          y si hay más medicamentos; al final las fechas del viaje. Después puedes editar todo desde la ficha del
          jugador.
        </Text>

        <Card style={styles.card} mode="outlined">
          {jugadores.length === 0 ? (
            <Card.Content>
              <Text style={styles.muted}>Sin jugadores. Crea el primero.</Text>
            </Card.Content>
          ) : (
            jugadores.map((j) => (
              <View key={j.id}>
                <List.Item
                  title={j.nombre}
                  description={`${j.telefono}${j.equipo ? ` · ${j.equipo}` : ''}`}
                  onPress={() => abrirDetalle(j)}
                  right={() => (
                    <View style={styles.rowBtns}>
                      <IconButton icon="chevron-right" onPress={() => abrirDetalle(j)} />
                      <IconButton icon="delete" iconColor="#ff8a80" onPress={() => askDeleteJug(j)} />
                    </View>
                  )}
                />
                <Divider />
              </View>
            ))
          )}
          <Card.Actions>
            <Button mode="contained-tonal" onPress={abrirDialogAltaJugador}>
              Añadir jugador
            </Button>
          </Card.Actions>
        </Card>

        <Card style={[styles.card, styles.dangerZone]} mode="outlined">
          <Card.Content>
            <Text variant="titleSmall" style={styles.dangerTitle}>
              Nuevo viaje / reinicio
            </Text>
            <Text style={styles.muted}>
              Borra todos los datos locales para empezar con jugadores y medicación nuevos.
            </Text>
          </Card.Content>
          <Card.Actions>
            <Button mode="contained" buttonColor="#b71c1c" textColor="#fff" onPress={askPurgeAll}>
              Borrar todos los registros
            </Button>
          </Card.Actions>
        </Card>
      </ScrollView>

      <Portal>
        <Dialog visible={dlgJug} onDismiss={cerrarDialogAlta}>
          <Dialog.Title>{tituloWizard()}</Dialog.Title>

          {wizPhase === WIZ.JUGADOR && (
            <>
              <Dialog.ScrollArea style={styles.dialogScroll}>
                <View style={styles.dialogInner}>
                  <TextInput label="Nombre" value={jn} onChangeText={setJn} mode="outlined" style={styles.input} />
                  <TextInput
                    label="Teléfono (con prefijo)"
                    value={jt}
                    onChangeText={setJt}
                    mode="outlined"
                    keyboardType="phone-pad"
                    placeholder="+34600111222"
                    style={styles.input}
                  />
                  <TextInput label="Equipo (opcional)" value={je} onChangeText={setJe} mode="outlined" style={styles.input} />
                </View>
              </Dialog.ScrollArea>
              <Dialog.Actions>
                <Button onPress={cerrarDialogAlta}>Cancelar</Button>
                <Button onPress={wizContinuarJugador}>Siguiente</Button>
              </Dialog.Actions>
            </>
          )}

          {wizPhase === WIZ.MED_DATOS && (
            <>
              <Dialog.ScrollArea style={styles.dialogScroll}>
                <View style={styles.dialogInner}>
                  <TextInput label="Medicamento" value={wMedN} onChangeText={setWMedN} mode="outlined" style={styles.input} />
                  <TextInput
                    label="Descripción (opcional)"
                    value={wMedD}
                    onChangeText={setWMedD}
                    mode="outlined"
                    multiline
                    style={styles.input}
                  />
                  <Text variant="bodySmall" style={styles.muted}>
                    Hora de la toma 1
                  </Text>
                  <View style={styles.tomaRow}>
                    <TextInput
                      label="Hora (HH:mm)"
                      value={wH1}
                      onChangeText={setWH1}
                      mode="outlined"
                      dense
                      style={styles.tomaInput}
                    />
                    <TextInput
                      label="Cant."
                      value={wC1}
                      onChangeText={setWC1}
                      mode="outlined"
                      dense
                      style={styles.tomaInputCant}
                    />
                  </View>
                </View>
              </Dialog.ScrollArea>
              <Dialog.Actions>
                <Button onPress={cerrarDialogAlta}>Cancelar</Button>
                <Button onPress={wizContinuarMedDatos}>Siguiente</Button>
              </Dialog.Actions>
            </>
          )}

          {wizPhase === WIZ.PREG_MAS_TOMAS && (
            <>
              <Dialog.Content>
                <Text variant="bodyMedium" style={styles.preguntaTexto}>
                  ¿Hay más tomas para «{wCurMed?.nombre}»?
                </Text>
                <Text variant="bodySmall" style={styles.muted}>
                  Toma 1 ya está indicada. Si necesitas otro horario el mismo día, pulsa Sí.
                </Text>
              </Dialog.Content>
              <Dialog.Actions style={styles.preguntaActions}>
                <Button mode="contained-tonal" onPress={wizNoMasTomas}>
                  No
                </Button>
                <Button mode="contained" onPress={wizSiMasTomas}>
                  Sí
                </Button>
              </Dialog.Actions>
            </>
          )}

          {wizPhase === WIZ.TOMA_EXTRA && (
            <>
              <Dialog.ScrollArea style={styles.dialogScroll}>
                <View style={styles.dialogInner}>
                  <Text variant="bodySmall" style={styles.muted}>
                    Medicamento: {wCurMed?.nombre}
                  </Text>
                  <View style={styles.tomaRow}>
                    <TextInput
                      label="Hora (HH:mm)"
                      value={wExtraH}
                      onChangeText={setWExtraH}
                      mode="outlined"
                      dense
                      style={styles.tomaInput}
                    />
                    <TextInput
                      label="Cant."
                      value={wExtraC}
                      onChangeText={setWExtraC}
                      mode="outlined"
                      dense
                      style={styles.tomaInputCant}
                    />
                  </View>
                </View>
              </Dialog.ScrollArea>
              <Dialog.Actions>
                <Button onPress={() => setWizPhase(WIZ.PREG_MAS_TOMAS)}>Volver</Button>
                <Button onPress={wizAnadirTomaExtra}>Añadir toma</Button>
              </Dialog.Actions>
            </>
          )}

          {wizPhase === WIZ.PREG_MAS_MEDS && (
            <>
              <Dialog.Content>
                <Text variant="bodyMedium" style={styles.preguntaTexto}>
                  ¿Hay más medicamentos para este jugador?
                </Text>
              </Dialog.Content>
              <Dialog.Actions style={styles.preguntaActions}>
                <Button mode="contained-tonal" onPress={wizNoMasMeds}>
                  No
                </Button>
                <Button mode="contained" onPress={wizSiMasMeds}>
                  Sí
                </Button>
              </Dialog.Actions>
            </>
          )}

          {wizPhase === WIZ.FECHAS && (
            <>
              <Dialog.ScrollArea style={styles.dialogScroll}>
                <View style={styles.dialogInner}>
                  <Text variant="bodySmall" style={styles.muted}>
                    Se guardarán {wMedsList.length} medicamento(s) con sus tomas. Indica el periodo en que aplican los
                    avisos.
                  </Text>
                  <TextInput
                    label="Fecha inicio (YYYY-MM-DD)"
                    value={wFechaIni}
                    onChangeText={setWFechaIni}
                    mode="outlined"
                    style={styles.input}
                  />
                  <TextInput
                    label="Fecha fin (opcional, YYYY-MM-DD)"
                    value={wFechaFin}
                    onChangeText={setWFechaFin}
                    mode="outlined"
                    placeholder="Vacío = sin fecha fin"
                    style={styles.input}
                  />
                </View>
              </Dialog.ScrollArea>
              <Dialog.Actions>
                <Button onPress={() => setWizPhase(WIZ.PREG_MAS_MEDS)}>Atrás</Button>
                <Button onPress={wizGuardarFinal}>Guardar</Button>
              </Dialog.Actions>
            </>
          )}
        </Dialog>
      </Portal>

      <Snackbar visible={!!msg} onDismiss={() => setMsg(null)} duration={5000}>
        {msg}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 40 },
  sectionTitle: { marginTop: 8, marginBottom: 8, color: '#9fb0c3' },
  titlePlayer: { marginTop: 8, color: '#e8eef5' },
  card: { marginBottom: 16, backgroundColor: '#151b24' },
  dangerZone: { borderColor: '#b71c1c' },
  dangerTitle: { color: '#ff8a80', marginBottom: 4 },
  muted: { color: '#9fb0c3' },
  help: { color: '#7a8a9e', marginBottom: 12, lineHeight: 20 },
  input: { marginBottom: 8 },
  dialogScroll: { maxHeight: 480 },
  dialogInner: { paddingHorizontal: 24, paddingBottom: 8 },
  rowBtns: { flexDirection: 'row', alignItems: 'center' },
  btnPad: { marginBottom: 16 },
  formSection: { marginTop: 12, marginBottom: 6, color: '#9fb0c3' },
  tomaRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  tomaInput: { flex: 1, marginBottom: 8 },
  tomaInputCant: { width: 88, marginBottom: 8 },
  preguntaTexto: { marginBottom: 8, color: '#e8eef5' },
  preguntaActions: { justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
});
