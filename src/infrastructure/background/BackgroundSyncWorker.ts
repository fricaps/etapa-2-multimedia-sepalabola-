import * as BackgroundFetch from 'expo-background-fetch';
import * as TaskManager from 'expo-task-manager';

export const BACKGROUND_SYNC_TASK = 'EDURURAL_CONTROLLED_SYNC_TASK';

type SyncExecutor = () => Promise<boolean>;
let registeredExecutor: SyncExecutor | null = null;

// Definición global requerida por expo-task-manager
TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
  try {
    if (!registeredExecutor) {
      return BackgroundFetch.BackgroundFetchResult.NoData;
    }

    const hadWork = await registeredExecutor();
    return hadWork
      ? BackgroundFetch.BackgroundFetchResult.NewData
      : BackgroundFetch.BackgroundFetchResult.NoData;
  } catch {
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }
});

const MIN_INTERVAL_SECONDS = 15 * 60; // Mínimo que respeta Android para preservar batería

export class BackgroundSyncWorker {
  /**
   * Registra (o reprograma) la tarea periódica. El intervalo viene del perfil activo
   * en restricciones.json y nunca baja de 15 minutos.
   */
  static async register(
    executor: SyncExecutor,
    intervalSeconds: number = MIN_INTERVAL_SECONDS
  ): Promise<void> {
    registeredExecutor = executor;

    const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK);
    if (isRegistered) {
      await BackgroundFetch.unregisterTaskAsync(BACKGROUND_SYNC_TASK);
    }

    await BackgroundFetch.registerTaskAsync(BACKGROUND_SYNC_TASK, {
      minimumInterval: Math.max(intervalSeconds, MIN_INTERVAL_SECONDS),
      stopOnTerminate: false,
      startOnBoot: true,
    });
  }
}
