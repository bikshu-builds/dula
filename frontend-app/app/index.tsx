import { View, Image, StyleSheet } from "react-native";
import { router } from "expo-router";
import { useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export default function Index() {
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const adminToken = await AsyncStorage.getItem("adminToken");
        if (adminToken) {
          router.replace("/Admin/Dashboard");
          return;
        }

        const supportToken = await AsyncStorage.getItem("supportUserToken");
        if (supportToken) {
          router.replace("/SupportUser/Dashboard");
          return;
        }
      } catch (e) {
        console.error("Auth check failed:", e);
      }

      // No session found — go to Support User login by default
      router.replace("/SupportUser/Login");
    }, 2500);

    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={styles.container}>
      <Image
        source={require("../assets/images/Chatte-1.gif")}
        style={styles.logo}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f4f8ff",
    justifyContent: "center",
    alignItems: "center",
  },
  logo: {
    width: 400,
    height: 400,
  },
});
