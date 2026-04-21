# Medicacion

App React Native (Expo) para gestión de jugadores, medicamentos, tomas diarias y notificaciones.

## En otro ordenador (seguir compilando)

1. **Clonar** el repositorio (necesitas haber hecho `git push` desde el PC donde trabajas ahora).

   ```bash
   git clone https://github.com/Monteromiguel1969/medicamentos.git
   cd medicamentos
   ```

2. **Instalar dependencias** (no se sube `node_modules` a Git; es normal y ocupa mucho).

   ```bash
   npm ci
   ```

   Si no tienes `package-lock.json` actualizado, usa `npm install`.

3. **Compilar APK release (Windows)** desde la raíz del proyecto:

   ```bash
   build_apk.bat
   ```

   La APK queda en `android/app/build/outputs/apk/release/app-release.apk` y el script la copia a `releases\Medicacion-<versión>.apk` (según `build_apk.bat`).

4. **Requisitos típicos**: Node.js LTS, Android SDK / JDK configurados para compilar proyectos React Native (mismo entorno que en este equipo).

## Notas

- Las **APK** en `releases/*.apk` no están en Git por tamaño; las generas de nuevo con el script.
- El archivo `releases/VERSION.txt` indica la versión del último build referenciado.
