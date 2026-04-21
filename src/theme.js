import { MD3DarkTheme } from 'react-native-paper';

/** Tema oscuro deportivo (acentos neón sobre fondo profundo). */
export const chemistDarkTheme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#00e676',
    primaryContainer: '#003d24',
    secondary: '#ff9100',
    secondaryContainer: '#4a2800',
    tertiary: '#40c4ff',
    background: '#0b0f14',
    surface: '#151b24',
    surfaceVariant: '#1e2733',
    error: '#ff5252',
    outline: '#3d4a5c',
    onSurface: '#e8eef5',
    onSurfaceVariant: '#b0bcc9',
    onPrimary: '#00150c',
    elevation: {
      ...MD3DarkTheme.colors.elevation,
      level0: 'transparent',
      level1: '#151b24',
      level2: '#1a222c',
      level3: '#1e2733',
      level4: '#222b38',
      level5: '#26303e',
    },
  },
};
