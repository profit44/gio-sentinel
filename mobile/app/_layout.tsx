import '@/src/services/background'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as Notifications from 'expo-notifications'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { RadarProvider } from '@/src/state/radar-context'
import { C } from '@/src/ui/theme'

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
})

export default function RootLayout() {
  return (
    <AppProviders>
      <RadarProvider>
        <Stack screenOptions={{ headerStyle: { backgroundColor: C.bg }, headerTintColor: C.text, contentStyle: { backgroundColor: C.bg } }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="token/[mint]" options={{ title: 'Risk cards' }} />
          <Stack.Screen name="add" options={{ title: 'Add to radar' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings & checks' }} />
        </Stack>
      </RadarProvider>
      <StatusBar style="light" />
    </AppProviders>
  )
}
