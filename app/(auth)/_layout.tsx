/** Auth flow stack — pushed screens (landing/login/identifier/otp/…), no headers of its own; each screen builds its own StepHeader. */
import { Stack } from 'expo-router';

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
