# EduRural Nicaragua – Fase 2: Diseño del Entorno

Escenario: app educativa multimedia para escuelas rurales de Nicaragua. Android de entrada (1–2 GB RAM), redes 2G/3G intermitentes, datos de menores.

## 1. Selección de entorno (IDE)
**Elegido:** WebStorm (familia PhpStorm/WebStorm de JetBrains).
- Refactorización avanzada para JavaScript/TypeScript y soporte nativo de Git (slide 7).
- Soporta React Native/Expo y TypeScript sin plugins pesados; la arquitectura por capas (domain / data / infrastructure / presentation) se navega y refactoriza con seguridad.
- Descartado NetBeans: su fortaleza es HTML5/JS clásico, pero su soporte de TypeScript/React Native es menor.
- Configuración mínima: Node LTS, plugin de Expo/React Native, ESLint + Prettier, depuración con emulador Android de 1 GB de RAM.

## 2. Selección de motor (framework)
**Elegido:** React Native (con Expo), una sola base de código para Android/iOS.
- Usa componentes nativos del sistema (slide 7) → buen rendimiento en gama baja con listas virtualizadas (FlashList).
- Reutilización de código multiplataforma (caso Facebook Ads Manager, slide 9: 85 % reutilizado).
- Ecosistema para lo que exige el escenario: SQLite cifrado, Keystore, NetInfo, BackgroundFetch, expo-battery.
- **Comparación con las opciones de la slide 12:** Flutter ofrece render propio y consistencia visual, pero implica Dart y motor gráfico propio (mayor tamaño de APK y RAM base); Ionic es el más rápido de desplegar pero tiene el menor rendimiento nativo (slide 7), que pesa en 1 GB de RAM.
- Riesgo asumido: JavaScript exige disciplina con las dependencias (slide 6); se fija versión exacta en package.json.

## 3. Archivos de restricción
`config/restricciones.json` (la slide 8 acepta XML/JSON) define sin reescribir código:
| Concepto | Perfil A (1 GB) | Perfil B (8 GB) |
|---|---|---|
| Caché multimedia máxima | 50 MB | 300 MB |
| Peso máximo de paquete | 5 MB | 25 MB |
| Sincronización en segundo plano | 30 min | 15 min |

Además: timeout, reintentos y lote de sync, batería mínima para descarga diferida (20 %), calidad de imagen y altura máxima de video (360 px).
El perfil se elige solo según la RAM (umbral 3 GB) y, si no se puede leer, se usa el más conservador (A).

## 4. Validación (SDLC)
- Red: Network Link Conditioner / emulador con perfil 2G-3G; probar avión, señal intermitente y batería < 20 %.
- Rendimiento: perfilar RAM con el perfil A forzado en el emulador de 1 GB.
- Seguridad: escaneo con MobSF (SAST) y OWASP ZAP sobre el backend; revisar cifrado en reposo (SQLCipher + Keystore).
