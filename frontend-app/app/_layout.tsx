import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "../global.css"

export default function RootLayout() {
  const [loaded] = useFonts({
    "Geom-Regular": require("../assets/fonts/Geom-Regular.ttf"),
    "Geom-Medium": require("../assets/fonts/Geom-Medium.ttf"),
    "Geom-SemiBold": require("../assets/fonts/Geom-SemiBold.ttf"),
    "Geom-Bold": require("../assets/fonts/Geom-Bold.ttf"),
    "Geom-ExtraBold": require("../assets/fonts/Geom-ExtraBold.ttf"),
  });
  if (!loaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="+not-found" options={{ headerShown: false }} />
        <Stack.Screen name="SupportUser/Login" options={{ headerShown: false }} />
        <Stack.Screen name="Admin" options={{ headerShown: false }} />
        <Stack.Screen name="SupportUser" options={{ headerShown: false }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
