import { View, Text, Image, StyleSheet, TouchableOpacity, Animated } from "react-native";
import { router } from "expo-router";
import { useEffect, useRef } from "react";

export default function NotFound() {
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(30)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 700,
                delay: 200,
                useNativeDriver: true,
            }),
            Animated.timing(slideAnim, {
                toValue: 0,
                duration: 600,
                delay: 200,
                useNativeDriver: true,
            }),
        ]).start();
    }, []);

    return (
        <View style={styles.container}>
            {/* Logo animation */}
            <Image
                source={require("../assets/images/Chatte-1.gif")}
                style={styles.logo}
                resizeMode="contain"
            />

            {/* Animated text section */}
            <Animated.View
                style={[
                    styles.textContainer,
                    { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
                ]}
            >
                <Text style={styles.errorCode}>404</Text>
                <Text style={styles.title}>Page Not Found</Text>
                <Text style={styles.subtitle}>
                    Oops! The page you're looking for doesn't exist or has been moved.
                </Text>

                <TouchableOpacity
                    style={styles.button}
                    onPress={() => router.replace("/")}
                    activeOpacity={0.8}
                >
                    <Text style={styles.buttonText}>Go Home</Text>
                </TouchableOpacity>
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#f4f8ff",
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 32,
    },
    logo: {
        width: 260,
        height: 260,
    },
    textContainer: {
        alignItems: "center",
        marginTop: 8,
    },
    errorCode: {
        fontSize: 72,
        fontFamily: "Geom-ExtraBold",
        color: "#4f6ef7",
        lineHeight: 80,
        letterSpacing: -2,
    },
    title: {
        fontSize: 24,
        fontFamily: "Geom-Bold",
        color: "#1a1a2e",
        marginTop: 4,
        marginBottom: 12,
    },
    subtitle: {
        fontSize: 14,
        fontFamily: "Geom-Regular",
        color: "#7b8aab",
        textAlign: "center",
        lineHeight: 22,
        maxWidth: 280,
        marginBottom: 32,
    },
    button: {
        backgroundColor: "#4f6ef7",
        paddingHorizontal: 40,
        paddingVertical: 14,
        borderRadius: 30,
        shadowColor: "#4f6ef7",
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.35,
        shadowRadius: 12,
        elevation: 6,
    },
    buttonText: {
        color: "#ffffff",
        fontSize: 15,
        fontFamily: "Geom-SemiBold",
        letterSpacing: 0.5,
    },
});
