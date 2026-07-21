/** Settings stack — opened as a modal sheet from Me; sub-screens push inside it. */
import { Stack } from 'expo-router';

export default function SettingsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
