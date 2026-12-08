import * as BackgroundTask from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import { radarPass } from './runtime'

/**
 * Periodic radar check in the background (Android WorkManager via expo-background-task; the OS decides the exact time,
 * minimum interval 15 minutes). Must be defined at module scope so the headless JS task can find it.
 */
export const RADAR_TASK = 'gio-sentinel-radar'
TaskManager.defineTask(RADAR_TASK, async () => {
  try {
    await radarPass('background')
    return BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

export async function registerRadarTask(): Promise<string> {
  const status = await BackgroundTask.getStatusAsync()
  if (status === BackgroundTask.BackgroundTaskStatus.Restricted) return 'Background checks are restricted by the system.'
  if (!(await TaskManager.isTaskRegisteredAsync(RADAR_TASK))) await BackgroundTask.registerTaskAsync(RADAR_TASK, { minimumInterval: 15 })
  return 'Background checks every ~15 min (Android decides the exact time).'
}
