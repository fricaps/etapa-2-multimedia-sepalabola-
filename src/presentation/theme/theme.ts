import { Platform, StatusBar } from 'react-native';

export const colors = {
  bg: '#F1F5F9',
  card: '#FFFFFF',
  border: '#E2E8F0',
  text: '#0F172A',
  textSoft: '#475569',
  primary: '#0369A1',
  primarySoft: '#E0F2FE',
  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  neutral: '#475569',
  neutralSoft: '#E2E8F0',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

/** Margen superior para no quedar debajo de la barra de estado. */
export const topInset = Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 48;

/** Tamaño mínimo recomendado para zonas táctiles. */
export const MIN_TOUCH = 48;
