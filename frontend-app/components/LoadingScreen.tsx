import { View, Image, StyleSheet } from "react-native";

export default function LoadingScreen() {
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
        width: 260,
        height: 260,
    },
});
