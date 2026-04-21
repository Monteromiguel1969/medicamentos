@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================
echo Medicacion - APK Release (Android)
echo Raiz: %CD%
echo ============================================

echo.
echo [1/5] Limpiando caches (Metro / Gradle intermedios^)...
if exist "node_modules\.cache" rmdir /s /q "node_modules\.cache" 2>nul
if exist "%TEMP%\haste-map-*" del /q "%TEMP%\haste-map-*" 2>nul
if exist "%TEMP%\metro-*" rmdir /s /q "%TEMP%\metro-*" 2>nul

echo.
echo [2/5] Gradle clean (omitido^): gradlew clean puede fallar en RN 0.81+ con CMake/codegen.
echo       Para limpieza profunda: borra android\app\build y android\app\.cxx y vuelve a compilar.
if not exist "android\gradlew.bat" (
  echo ERROR: No se encontro android\gradlew.bat. Ejecuta npm install en la raiz del proyecto.
  exit /b 1
)

echo.
echo [3/5] Bundle JavaScript (Android^)...
if not exist "android\app\src\main\assets" mkdir "android\app\src\main\assets"
call npx react-native bundle --platform android --dev false --entry-file index.js --bundle-output android/app/src/main/assets/index.android.bundle --assets-dest android/app/src/main/res
if errorlevel 1 exit /b 1

echo.
echo [4/5] assembleRelease...
pushd android
call gradlew.bat assembleRelease
popd
if errorlevel 1 exit /b 1

echo.
echo OK. APK generada en:
echo   android\app\build\outputs\apk\release\
echo.
echo [5/5] Copiando a releases\...
if not exist "releases" mkdir "releases"
copy /Y "android\app\build\outputs\apk\release\app-release.apk" "releases\Medicacion-1.2.2.apk"
if errorlevel 1 (
  echo ADVERTENCIA: No se pudo copiar a releases\
) else (
  echo Copia: releases\Medicacion-1.2.2.apk
)
echo.
REM Si Gradle falla con rutas largas en Windows (MAX_PATH), compila desde una ruta corta p.ej. C:\CT\CHEMIST_TIME
echo.
endlocal
exit /b 0
