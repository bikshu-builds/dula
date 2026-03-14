import React, { useState } from "react";
import {
    View,
    Text,
    TextInput,
    Image,
    KeyboardAvoidingView,
    Platform,
    Alert,
    ActivityIndicator,
    TouchableOpacity,
    RefreshControl,
    ScrollView,
} from "react-native";
import {
    UserCircleIcon,
    KeyIcon,
    EnvelopeIcon,
} from "react-native-heroicons/outline";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import api, { encryptMessage } from "../../service/api";

export default function Login() {
    const router = useRouter();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [secureEntry, setSecureEntry] = useState(true);
    const [isLoading, setIsLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    const [refreshing, setRefreshing] = useState(false);



    const onRefresh = async () => {
        setRefreshing(true);
        setEmail("");
        setPassword("");
        setErrorMsg("");
        setTimeout(() => {
            setRefreshing(false);
        }, 1000);
    }
    const handleLogin = async () => {
        if (!email || !password) {
            setErrorMsg("Please enter both email and password.");
            return;
        }

        setErrorMsg("");
        setIsLoading(true);

        try {
            const payload = JSON.stringify({
                email: email.trim(),
                password,
            });

            const encryptedToken = encryptMessage(payload);

            const response = await api.post("/support-users/login", {
                token: encryptedToken,
            });

            if (response.data.success) {
                await AsyncStorage.setItem("supportUserToken", response.data.token);
                await AsyncStorage.setItem("supportUser", response.data.user);
                Alert.alert("Success", "Logged in successfully!");
                router.replace("/SupportUser/Dashboard");
            }
        } catch (error: any) {
            const msg =
                error.response?.data?.message ||
                "Something went wrong. Please try again.";
            setErrorMsg(msg);
            console.log(error);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <SafeAreaView className="flex-1 bg-[#f4f6fa]">
            <KeyboardAvoidingView
                behavior={Platform.OS === "ios" ? "padding" : "height"}
                keyboardVerticalOffset={Platform.OS === "android" ? 0 : 0}
                className="flex-1"
            >
                <ScrollView
                    contentContainerStyle={{ flexGrow: 1, justifyContent: "space-between" }}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    keyboardDismissMode="on-drag"
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            colors={["#000"]}          // Android spinner color
                            tintColor="#000"           // iOS spinner color
                        />
                    }>
                    {/* ---------------- TOP SECTION ---------------- */}
                    <View>
                        {/* Header */}
                        <View className="flex-row justify-end items-center px-6 pt-2">

                            <Link href="/Admin/Login">
                                <UserCircleIcon size={32} color="#000" />
                            </Link>
                        </View>

                        {/* Title */}
                        <Text className="text-4xl text-black text-center mt-4 font-geomSemiBold">
                            Welcome Back
                        </Text>

                        <Text className="text-gray-500 text-center mt-2 font-geomRegular">
                            Login to continue
                        </Text>

                        {/* Illustration */}
                        <View className="w-full h-36 mt-2 px-6 items-center">
                            <Image
                                source={require("../../assets/images/Main.png")}
                                className="w-50 h-48"
                                resizeMode="contain"
                            />
                        </View>
                    </View>

                    {/* ---------------- FORM SECTION ---------------- */}
                    <View className="px-9 mb-12">

                        {/* Email Input */}
                        <View className="mb-2 border-b border-gray-300 py-0 ">
                            <Text className="text-gray-500 font-geomMedium mb-1 text-sm">
                                Email
                            </Text>
                            <View className="flex-row items-center">
                                <EnvelopeIcon size={20} color="#555" className="mr-2" />
                                <TextInput
                                    className="flex-1 text-lg text-black font-geomRegular p-0 h-10 ml-2"
                                    placeholder="Enter your email"
                                    placeholderTextColor="#ccc"
                                    keyboardType="email-address"
                                    autoCapitalize="none"
                                    value={email}
                                    onChangeText={setEmail}
                                />
                            </View>
                        </View>

                        {/* Password Input */}
                        <View className="mb-8 border-b border-gray-300 py-0">
                            <Text className="text-gray-500 font-geomMedium mb-1 text-sm">
                                Password
                            </Text>
                            <View className="flex-row items-center justify-between">
                                <View className="flex-row items-center flex-1">
                                    <KeyIcon size={20} color="#555" className="mr-2" />
                                    <TextInput
                                        className="flex-1 text-lg text-black font-geomRegular p-0 h-10 ml-2"
                                        placeholder="Enter your password"
                                        placeholderTextColor="#ccc"
                                        secureTextEntry={secureEntry}
                                        autoCapitalize="none"
                                        value={password}
                                        onChangeText={setPassword}
                                        onSubmitEditing={handleLogin}
                                    />
                                </View>
                                <TouchableOpacity onPress={() => setSecureEntry(!secureEntry)} className="ml-2">
                                    <Text className="text-gray-400 font-geomMedium text-sm">
                                        {secureEntry ? "Show" : "Hide"}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        {/* Login Button */}
                        <TouchableOpacity
                            onPress={handleLogin}
                            disabled={isLoading}
                            className="bg-black rounded-2xl py-4 items-center mt-4 active:opacity-80"
                        >
                            {isLoading ? (
                                <ActivityIndicator color="#fff" />
                            ) : (
                                <Text className="text-white text-lg font-geomSemiBold">
                                    Login
                                </Text>
                            )}
                        </TouchableOpacity>

                        {/* Error Message */}
                        {errorMsg ? (
                            <View className="mt-4 bg-red-50 border border-red-200 rounded-xl p-3">
                                <Text className="text-red-600 text-center font-geomMedium">
                                    {errorMsg}
                                </Text>
                            </View>
                        ) : null}
                    </View>

                    {/* ---------------- FOOTER ---------------- */}
                    <View className="items-center pb-6 mt-4 mb-3">
                        <Text className="text-gray-400 text-sm font-geomRegular">
                            Powered by
                        </Text>
                        <Text className="text-black text-base tracking-widest font-geomSemiBold">
                            CHATTIE
                        </Text>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}