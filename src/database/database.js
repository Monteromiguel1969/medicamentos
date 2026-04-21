import * as SQLite from 'expo-sqlite';
import * as Notifications from 'expo-notifications';
import {
  cancelNotification,
  requestNotificationPermissions,
  rescheduleDoseAfterConfirm,
  scheduleDailyDoseNotification,
} from '../notifications/notifications';

const DB_NAME = 'chemist_time.db';

let dbInstance;

export async function getDb() {
  if (!dbInstance) {
    dbInstance = await SQLite.openDatabaseAsync(DB_NAME);
  }
  return dbInstance;
}

export function todayYmdLocal() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** ¿La fecha ymd (YYYY-MM-DD) está en el tramo de vigencia de la toma? */
export function isDosisVigenteEnFecha(fecha_inicio, fecha_fin, ymd) {
  const ini = (fecha_inicio || '').trim();
  if (!ini) {
    return true;
  }
  if (ymd < ini) {
    return false;
  }
  const fin = (fecha_fin || '').trim();
  if (!fin) {
    return true;
  }
  return ymd <= fin;
}

async function tryExecIgnoreDuplicateColumn(db, sql) {
  try {
    await db.execAsync(sql);
  } catch (e) {
    const msg = String(e?.message ?? e);
    if (/duplicate column/i.test(msg) || /already exists/i.test(msg)) {
      return;
    }
    throw e;
  }
}

async function migrateSchema(db) {
  let dosisCols = await db.getAllAsync(`PRAGMA table_info(dosis)`);
  let dosisNames = new Set(dosisCols.map((c) => c.name));
  if (!dosisNames.has('fecha_inicio')) {
    await tryExecIgnoreDuplicateColumn(
      db,
      `ALTER TABLE dosis ADD COLUMN fecha_inicio TEXT`,
    );
    await db.execAsync(
      `UPDATE dosis SET fecha_inicio = date('now','localtime') WHERE fecha_inicio IS NULL OR fecha_inicio = ''`,
    );
  }
  if (!dosisNames.has('fecha_fin')) {
    await tryExecIgnoreDuplicateColumn(db, `ALTER TABLE dosis ADD COLUMN fecha_fin TEXT`);
  }

  dosisCols = await db.getAllAsync(`PRAGMA table_info(dosis)`);
  dosisNames = new Set(dosisCols.map((c) => c.name));
  if (!dosisNames.has('fecha_inicio') || !dosisNames.has('fecha_fin')) {
    throw new Error(
      'Migración incompleta: la tabla dosis no tiene fecha_inicio/fecha_fin. Reinstala la app o borra datos de la aplicación.',
    );
  }

  const medCols = await db.getAllAsync(`PRAGMA table_info(medicamentos)`);
  const medNames = new Set(medCols.map((c) => c.name));
  if (!medNames.has('jugador_id')) {
    await tryExecIgnoreDuplicateColumn(
      db,
      `ALTER TABLE medicamentos ADD COLUMN jugador_id INTEGER REFERENCES jugadores(id) ON DELETE CASCADE`,
    );
  }

  const medColsAfter = await db.getAllAsync(`PRAGMA table_info(medicamentos)`);
  const medNamesAfter = new Set(medColsAfter.map((c) => c.name));
  if (!medNamesAfter.has('jugador_id')) {
    throw new Error(
      'Migración incompleta: medicamentos no tiene jugador_id. Reinstala la app o borra datos de la aplicación.',
    );
  }

  await db.execAsync(
    `CREATE INDEX IF NOT EXISTS idx_medicamentos_jugador ON medicamentos(jugador_id)`,
  );
}

export async function initDatabase() {
  const db = await getDb();
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS jugadores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      telefono TEXT NOT NULL,
      equipo TEXT
    );

    CREATE TABLE IF NOT EXISTS medicamentos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      descripcion TEXT,
      jugador_id INTEGER,
      FOREIGN KEY (jugador_id) REFERENCES jugadores(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS dosis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      jugador_id INTEGER NOT NULL,
      medicamento_id INTEGER NOT NULL,
      hora TEXT NOT NULL,
      cantidad TEXT NOT NULL,
      notificacion_id TEXT,
      fecha_inicio TEXT NOT NULL,
      fecha_fin TEXT,
      FOREIGN KEY (jugador_id) REFERENCES jugadores(id) ON DELETE CASCADE,
      FOREIGN KEY (medicamento_id) REFERENCES medicamentos(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS historial (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dosis_id INTEGER NOT NULL,
      fecha_hora_confirmacion TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT 'Tomado',
      FOREIGN KEY (dosis_id) REFERENCES dosis(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_dosis_jugador ON dosis(jugador_id);
    CREATE INDEX IF NOT EXISTS idx_historial_dosis ON historial(dosis_id);
  `);

  await migrateSchema(db);
}

export function parseHora(hora) {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hora || '').trim());
  if (!m) {
    return null;
  }
  const h = Math.min(23, Math.max(0, parseInt(m[1], 10)));
  const min = Math.min(59, Math.max(0, parseInt(m[2], 10)));
  return { hour: h, minute: min };
}

export function horaSortKey(hora) {
  const p = parseHora(hora);
  if (!p) {
    return 9999;
  }
  return p.hour * 60 + p.minute;
}

function normalizeYmd(s) {
  const t = (s || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) {
    return null;
  }
  return t;
}

function addDaysYmd(ymd, days) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/** Tomas del día en el dashboard: solo vigentes hoy. */
export async function getTomasDelDia() {
  const db = await getDb();
  const ymd = todayYmdLocal();
  const rows = await db.getAllAsync(
    `
    SELECT
      d.id AS dosis_id,
      d.hora,
      d.cantidad,
      d.notificacion_id,
      d.fecha_inicio,
      d.fecha_fin,
      j.id AS jugador_id,
      j.nombre AS jugador_nombre,
      j.telefono,
      j.equipo,
      m.id AS medicamento_id,
      m.nombre AS medicamento_nombre,
      m.descripcion AS medicamento_desc
    FROM dosis d
    INNER JOIN jugadores j ON j.id = d.jugador_id
    INNER JOIN medicamentos m ON m.id = d.medicamento_id
    WHERE date(?) >= d.fecha_inicio
      AND (d.fecha_fin IS NULL OR d.fecha_fin = '' OR date(?) <= d.fecha_fin)
    ORDER BY d.hora ASC
  `,
    [ymd, ymd],
  );

  const now = new Date();

  const result = [];
  for (const r of rows) {
    const hist = await db.getAllAsync(
      `SELECT id FROM historial
       WHERE dosis_id = ?
         AND substr(fecha_hora_confirmacion, 1, 10) = ?`,
      [r.dosis_id, ymd],
    );
    const confirmada = hist.length > 0;
    const parts = parseHora(r.hora);
    let minutosHoy = null;
    if (parts) {
      const t = new Date(now);
      t.setHours(parts.hour, parts.minute, 0, 0);
      minutosHoy = t.getTime();
    }
    const pasada = minutosHoy != null && minutosHoy <= now.getTime();

    result.push({
      ...r,
      confirmada,
      pasada,
      alertaRoja: !confirmada && pasada,
    });
  }

  result.sort((a, b) => horaSortKey(a.hora) - horaSortKey(b.hora));
  return result;
}

export async function confirmarToma(dosisId) {
  const db = await getDb();
  const ymd = todayYmdLocal();
  const row = await db.getAllAsync(
    `
    SELECT d.id, d.hora, d.cantidad, d.notificacion_id, d.fecha_inicio, d.fecha_fin,
           j.nombre AS jugador_nombre, m.nombre AS medicamento_nombre
    FROM dosis d
    JOIN jugadores j ON j.id = d.jugador_id
    JOIN medicamentos m ON m.id = d.medicamento_id
    WHERE d.id = ?
  `,
    [dosisId],
  );
  if (!row.length) {
    throw new Error('Dosis no encontrada');
  }
  const d = row[0];
  if (!isDosisVigenteEnFecha(d.fecha_inicio, d.fecha_fin, ymd)) {
    throw new Error('Esta toma no está vigente en la fecha actual');
  }

  const nowIso = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO historial (dosis_id, fecha_hora_confirmacion, estado) VALUES (?, ?, 'Tomado')`,
    [dosisId, nowIso],
  );

  const parts = parseHora(d.hora);
  if (!parts) {
    return;
  }

  const tomorrowYmd = addDaysYmd(ymd, 1);
  if (!isDosisVigenteEnFecha(d.fecha_inicio, d.fecha_fin, tomorrowYmd)) {
    await cancelNotification(d.notificacion_id);
    await db.runAsync(`UPDATE dosis SET notificacion_id = NULL WHERE id = ?`, [dosisId]);
    return;
  }

  await requestNotificationPermissions();

  const newNotifId = await rescheduleDoseAfterConfirm({
    doseId: dosisId,
    jugadorNombre: d.jugador_nombre,
    medicamentoNombre: d.medicamento_nombre,
    cantidad: d.cantidad,
    hour: parts.hour,
    minute: parts.minute,
    previousNotificationId: d.notificacion_id,
  });

  if (newNotifId) {
    await db.runAsync(`UPDATE dosis SET notificacion_id = ? WHERE id = ?`, [newNotifId, dosisId]);
  }
}

export async function getJugadores() {
  const db = await getDb();
  return db.getAllAsync(`SELECT * FROM jugadores ORDER BY nombre COLLATE NOCASE ASC`);
}

export async function addJugador({ nombre, telefono, equipo }) {
  const db = await getDb();
  const res = await db.runAsync(
    `INSERT INTO jugadores (nombre, telefono, equipo) VALUES (?, ?, ?)`,
    [nombre.trim(), telefono.trim(), equipo?.trim() || null],
  );
  return res.lastInsertRowId;
}

export async function deleteJugador(id) {
  const db = await getDb();
  const doses = await db.getAllAsync(`SELECT id, notificacion_id FROM dosis WHERE jugador_id = ?`, [id]);
  for (const d of doses) {
    await cancelNotification(d.notificacion_id);
  }
  await db.runAsync(`DELETE FROM jugadores WHERE id = ?`, [id]);
}

/** Medicamentos asignados a un jugador (viajes: catálogo por persona). */
export async function getMedicamentosPorJugador(jugadorId) {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT * FROM medicamentos WHERE jugador_id = ? ORDER BY nombre COLLATE NOCASE ASC`,
    [jugadorId],
  );
}

export async function addMedicamento({ nombre, descripcion, jugador_id }) {
  if (!jugador_id) {
    throw new Error('Debe indicarse el jugador');
  }
  const db = await getDb();
  const res = await db.runAsync(
    `INSERT INTO medicamentos (nombre, descripcion, jugador_id) VALUES (?, ?, ?)`,
    [nombre.trim(), descripcion?.trim() || '', jugador_id],
  );
  return res.lastInsertRowId;
}

/**
 * Alta completa: jugador + N medicamentos, cada uno con una o más tomas (HH:mm).
 * `medicamentos`: [{ nombre, descripcion, tomas: [{ hora, cantidad }, ...] }, ...]
 */
export async function altaJugadorConMedicacionCompleta({
  nombre,
  telefono,
  equipo,
  fecha_inicio,
  fecha_fin,
  medicamentos,
}) {
  const n = (nombre || '').trim();
  const tel = (telefono || '').trim();
  if (!n || !tel) {
    throw new Error('Nombre y teléfono son obligatorios.');
  }

  const list = Array.isArray(medicamentos) ? medicamentos : [];
  if (list.length === 0) {
    throw new Error('Indica al menos un medicamento.');
  }

  const ini = normalizeYmd(fecha_inicio) || todayYmdLocal();
  const finRaw = (fecha_fin || '').trim();
  const fin = finRaw ? normalizeYmd(finRaw) : null;
  if (finRaw && !fin) {
    throw new Error('Fecha fin inválida (usa YYYY-MM-DD)');
  }
  if (fin && fin < ini) {
    throw new Error('La fecha fin no puede ser anterior a la fecha inicio');
  }

  const medsResolved = [];
  for (const med of list) {
    const nom = (med?.nombre || '').trim();
    if (!nom) {
      throw new Error('Cada medicamento debe tener nombre.');
    }
    const desc = (med?.descripcion || '').trim() || '';
    const tomas = Array.isArray(med?.tomas) ? med.tomas : [];
    const tomasOk = [];
    for (const t of tomas) {
      const h = (t?.hora || '').trim();
      if (!h) {
        continue;
      }
      const parts = parseHora(h);
      if (!parts) {
        throw new Error(`Hora inválida: "${h}" (usa HH:mm, p. ej. 09:30)`);
      }
      const c = (t?.cantidad || '').trim() || '1';
      tomasOk.push({ hora: h, cantidad: c, parts });
    }
    if (!tomasOk.length) {
      throw new Error(`El medicamento «${nom}» necesita al menos una toma con hora válida.`);
    }
    medsResolved.push({ nombre: nom, descripcion: desc, tomas: tomasOk });
  }

  const eq = (equipo || '').trim() || null;
  const db = await getDb();
  let jugadorId;
  const creadas = [];

  await db.withTransactionAsync(async () => {
    const rj = await db.runAsync(`INSERT INTO jugadores (nombre, telefono, equipo) VALUES (?, ?, ?)`, [n, tel, eq]);
    jugadorId = rj.lastInsertRowId;

    for (const med of medsResolved) {
      const rm = await db.runAsync(
        `INSERT INTO medicamentos (nombre, descripcion, jugador_id) VALUES (?, ?, ?)`,
        [med.nombre, med.descripcion, jugadorId],
      );
      const mid = rm.lastInsertRowId;
      for (const tm of med.tomas) {
        const rd = await db.runAsync(
          `INSERT INTO dosis (jugador_id, medicamento_id, hora, cantidad, notificacion_id, fecha_inicio, fecha_fin)
           VALUES (?, ?, ?, ?, NULL, ?, ?)`,
          [jugadorId, mid, tm.hora.trim(), tm.cantidad, ini, fin],
        );
        creadas.push({
          id: rd.lastInsertRowId,
          cantidad: tm.cantidad,
          parts: tm.parts,
          medicamentoNombre: med.nombre,
        });
      }
    }
  });

  await requestNotificationPermissions();
  const ymd = todayYmdLocal();
  if (isDosisVigenteEnFecha(ini, fin, ymd)) {
    for (const d of creadas) {
      const notifId = await scheduleDailyDoseNotification({
        doseId: d.id,
        jugadorNombre: n,
        medicamentoNombre: d.medicamentoNombre,
        cantidad: d.cantidad,
        hour: d.parts.hour,
        minute: d.parts.minute,
      });
      await db.runAsync(`UPDATE dosis SET notificacion_id = ? WHERE id = ?`, [notifId || null, d.id]);
    }
  }

  return { jugadorId };
}

export async function deleteMedicamento(id) {
  const db = await getDb();
  const doses = await db.getAllAsync(`SELECT id, notificacion_id FROM dosis WHERE medicamento_id = ?`, [id]);
  for (const d of doses) {
    await cancelNotification(d.notificacion_id);
  }
  await db.runAsync(`DELETE FROM medicamentos WHERE id = ?`, [id]);
}

export async function getDosisList() {
  const db = await getDb();
  return db.getAllAsync(
    `
    SELECT d.*, j.nombre AS jugador_nombre, m.nombre AS medicamento_nombre
    FROM dosis d
    JOIN jugadores j ON j.id = d.jugador_id
    JOIN medicamentos m ON m.id = d.medicamento_id
    ORDER BY j.nombre, m.nombre, d.hora
  `,
  );
}

export async function getDosisPorJugador(jugadorId) {
  const db = await getDb();
  return db.getAllAsync(
    `
    SELECT d.*, m.nombre AS medicamento_nombre
    FROM dosis d
    JOIN medicamentos m ON m.id = d.medicamento_id
    WHERE d.jugador_id = ?
    ORDER BY m.nombre COLLATE NOCASE ASC, d.hora ASC
  `,
    [jugadorId],
  );
}

/** Consulta: todas las tomas; filtro por jugador; orden por hora o por jugador+medicamento. */
export async function getTomasConsulta({ jugadorId = null, orden = 'hora' } = {}) {
  const db = await getDb();
  const base = `
    SELECT
      d.id AS dosis_id,
      d.hora,
      d.cantidad,
      d.fecha_inicio,
      d.fecha_fin,
      j.id AS jugador_id,
      j.nombre AS jugador_nombre,
      j.telefono,
      m.id AS medicamento_id,
      m.nombre AS medicamento_nombre
    FROM dosis d
    JOIN jugadores j ON j.id = d.jugador_id
    JOIN medicamentos m ON m.id = d.medicamento_id
  `;
  const where = jugadorId ? ` WHERE d.jugador_id = ? ` : '';
  const order =
    orden === 'jugador'
      ? ` ORDER BY j.nombre COLLATE NOCASE ASC, m.nombre COLLATE NOCASE ASC, d.hora ASC`
      : ` ORDER BY d.hora ASC, j.nombre COLLATE NOCASE ASC, m.nombre COLLATE NOCASE ASC`;
  if (jugadorId) {
    return db.getAllAsync(base + where + order, [jugadorId]);
  }
  return db.getAllAsync(base + order);
}

export async function addDosis({ jugador_id, medicamento_id, hora, cantidad, fecha_inicio, fecha_fin }) {
  const parts = parseHora(hora);
  if (!parts) {
    throw new Error('Hora inválida (usa HH:mm)');
  }
  const ini = normalizeYmd(fecha_inicio) || todayYmdLocal();
  const finRaw = (fecha_fin || '').trim();
  const fin = finRaw ? normalizeYmd(finRaw) : null;
  if (finRaw && !fin) {
    throw new Error('Fecha fin inválida (usa YYYY-MM-DD)');
  }
  if (fin && fin < ini) {
    throw new Error('La fecha fin no puede ser anterior a la fecha inicio');
  }

  const db = await getDb();
  const meta = await db.getAllAsync(
    `
    SELECT j.nombre AS jugador_nombre, m.nombre AS medicamento_nombre, m.jugador_id AS med_jugador
    FROM jugadores j, medicamentos m
    WHERE j.id = ? AND m.id = ?
  `,
    [jugador_id, medicamento_id],
  );
  if (!meta.length) {
    throw new Error('Jugador o medicamento no existe');
  }
  if (meta[0].med_jugador != null && meta[0].med_jugador !== jugador_id) {
    throw new Error('El medicamento no pertenece a este jugador');
  }

  const { jugador_nombre, medicamento_nombre } = meta[0];
  const c = (cantidad || '').trim() || '—';

  const res = await db.runAsync(
    `INSERT INTO dosis (jugador_id, medicamento_id, hora, cantidad, notificacion_id, fecha_inicio, fecha_fin)
     VALUES (?, ?, ?, ?, NULL, ?, ?)`,
    [jugador_id, medicamento_id, hora.trim(), c, ini, fin],
  );
  const newId = res.lastInsertRowId;

  await requestNotificationPermissions();
  const ymd = todayYmdLocal();
  if (isDosisVigenteEnFecha(ini, fin, ymd)) {
    const notifId = await scheduleDailyDoseNotification({
      doseId: newId,
      jugadorNombre: jugador_nombre,
      medicamentoNombre: medicamento_nombre,
      cantidad: c,
      hour: parts.hour,
      minute: parts.minute,
    });
    await db.runAsync(`UPDATE dosis SET notificacion_id = ? WHERE id = ?`, [notifId || null, newId]);
  }

  return newId;
}

export async function deleteDosis(id) {
  const db = await getDb();
  const rows = await db.getAllAsync(`SELECT notificacion_id FROM dosis WHERE id = ?`, [id]);
  if (rows.length) {
    await cancelNotification(rows[0].notificacion_id);
  }
  await db.runAsync(`DELETE FROM dosis WHERE id = ?`, [id]);
}

/** Elimina jugadores, medicamentos, dosis e historial; cancela todas las alarmas locales. */
export async function purgeAllTripData() {
  const db = await getDb();
  await db.execAsync(`
    DELETE FROM historial;
    DELETE FROM dosis;
    DELETE FROM medicamentos;
    DELETE FROM jugadores;
  `);
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/** Solo reprograma notificaciones para tomas vigentes «hoy»; cancela el resto. */
export async function syncAllScheduledNotifications() {
  const db = await getDb();
  await requestNotificationPermissions();
  const ymd = todayYmdLocal();
  const all = await db.getAllAsync(`
    SELECT d.id, d.hora, d.cantidad, d.notificacion_id, d.fecha_inicio, d.fecha_fin,
           j.nombre AS jugador_nombre, m.nombre AS medicamento_nombre
    FROM dosis d
    JOIN jugadores j ON j.id = d.jugador_id
    JOIN medicamentos m ON m.id = d.medicamento_id
  `);

  for (const d of all) {
    await cancelNotification(d.notificacion_id);
    await db.runAsync(`UPDATE dosis SET notificacion_id = NULL WHERE id = ?`, [d.id]);

    if (!isDosisVigenteEnFecha(d.fecha_inicio, d.fecha_fin, ymd)) {
      continue;
    }

    const parts = parseHora(d.hora);
    if (!parts) {
      continue;
    }

    const nid = await scheduleDailyDoseNotification({
      doseId: d.id,
      jugadorNombre: d.jugador_nombre,
      medicamentoNombre: d.medicamento_nombre,
      cantidad: d.cantidad,
      hour: parts.hour,
      minute: parts.minute,
    });
    if (nid) {
      await db.runAsync(`UPDATE dosis SET notificacion_id = ? WHERE id = ?`, [nid, d.id]);
    }
  }
}

function csvEscape(v) {
  if (v == null) {
    return '';
  }
  const s = String(v);
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function buildCsvExport() {
  const db = await getDb();
  const jugadores = await db.getAllAsync(`SELECT * FROM jugadores ORDER BY id`);
  const medicamentos = await db.getAllAsync(`SELECT * FROM medicamentos ORDER BY id`);
  const dosis = await db.getAllAsync(`SELECT * FROM dosis ORDER BY id`);
  const historial = await db.getAllAsync(`SELECT * FROM historial ORDER BY id`);

  const lines = [];
  const block = (title, cols, rows) => {
    lines.push(`== ${title} ==`);
    lines.push(cols.join(','));
    for (const r of rows) {
      lines.push(cols.map((c) => csvEscape(r[c])).join(','));
    }
    lines.push('');
  };

  block('jugadores', ['id', 'nombre', 'telefono', 'equipo'], jugadores);
  block('medicamentos', ['id', 'nombre', 'descripcion', 'jugador_id'], medicamentos);
  block(
    'dosis',
    ['id', 'jugador_id', 'medicamento_id', 'hora', 'cantidad', 'fecha_inicio', 'fecha_fin', 'notificacion_id'],
    dosis,
  );
  block('historial', ['id', 'dosis_id', 'fecha_hora_confirmacion', 'estado'], historial);

  return `\ufeff${lines.join('\n')}`;
}
