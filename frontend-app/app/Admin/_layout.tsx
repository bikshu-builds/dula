import { Stack } from "expo-router";

export default function AdminLayout() {
    return (
        <Stack>
            <Stack.Screen name="Login" options={{ headerShown: false }} />
            <Stack.Screen name="Dashboard" options={{ headerShown: false }} />
            <Stack.Screen name="NewProduct" options={{ headerShown: false }} />
            <Stack.Screen name="Products" options={{ headerShown: false }} />
            <Stack.Screen name="EditProduct" options={{ headerShown: false }} />
        </Stack>
    );
}