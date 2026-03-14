import 'react-native-get-random-values';
import axios from 'axios';
import CryptoJS from 'crypto-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5002/api';
const JWT_SECRET = process.env.EXPO_PUBLIC_MESSAGE_JWT_SECRET;

const api = axios.create({
    baseURL: API_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Add a request interceptor to add the auth token
api.interceptors.request.use(
    async (config) => {
        try {
            // Priority 1: Check if Authorization header is already set explicitly
            if (config.headers.Authorization) {
                return config;
            }

            // Priority 2: Try support user token
            const supportToken = await AsyncStorage.getItem('supportUserToken');
            if (supportToken) {
                config.headers.Authorization = `Bearer ${supportToken}`;
            } else {
                // Priority 3: Fallback to admin token
                const adminToken = await AsyncStorage.getItem('adminToken');
                if (adminToken) {
                    config.headers.Authorization = `Bearer ${adminToken}`;
                }
            }
        } catch (error) {
            console.error('API Interceptor Error:', error);
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

export const encryptMessage = (text: string): string => {
    if (!text) return "";
    try {
        if (!JWT_SECRET) {
            console.warn("Missing EXPO_PUBLIC_MESSAGE_JWT_SECRET for encryption!");
            return text; // Fallback
        }

        // Generate 16 bytes IV
        const ivHex = CryptoJS.lib.WordArray.random(16);

        // Derive 32-bye key from secret using SHA-256
        const key = CryptoJS.SHA256(JWT_SECRET);

        const encrypted = CryptoJS.AES.encrypt(text, key, {
            iv: ivHex,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7
        });

        // Backend requires <32-char-iv-hex>|<ciphertext-base64>
        return `${ivHex.toString(CryptoJS.enc.Hex)}|${encrypted.toString()}`;
    } catch (e) {
        console.error("Encryption error", e);
        return text;
    }
}


export const decryptMessage = (encryptedText: string): string => {
    if (!encryptedText) return "";

    // If it starts with 'gcm|', we know the React Native frontend can't decrypt it.
    // Return empty so the caller can handle it (e.g. by clearing storage) instead of crashing on JSON.parse
    if (encryptedText.startsWith('gcm|')) {
        return "";
    }

    try {
        let ivHex, cipherTextBase64;

        if (encryptedText.startsWith('mac|')) {
            const parts = encryptedText.split('|');
            // Format: mac|<ivHex>|<hmacHex>|<ciphertext>
            if (parts.length === 4) {
                ivHex = parts[1];
                cipherTextBase64 = parts[3];
            } else {
                return encryptedText;
            }
        } else if (encryptedText.includes('|')) {
            const pipeIdx = encryptedText.indexOf('|');
            ivHex = encryptedText.slice(0, pipeIdx);
            cipherTextBase64 = encryptedText.slice(pipeIdx + 1);
        } else if (encryptedText.includes(':')) {
            const colonIdx = encryptedText.indexOf(':');
            ivHex = encryptedText.slice(0, colonIdx);
            cipherTextBase64 = encryptedText.slice(colonIdx + 1);
        } else {
            return encryptedText;
        }

        if (!ivHex || !cipherTextBase64) return encryptedText;

        const iv = CryptoJS.enc.Hex.parse(ivHex);
        const key = CryptoJS.SHA256(JWT_SECRET || '');

        // AES Decrypt expects CypherParams object or formatted base64 string
        const decrypted = CryptoJS.AES.decrypt(cipherTextBase64, key, {
            iv: iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7
        });

        const result = decrypted.toString(CryptoJS.enc.Utf8);
        if (!result && cipherTextBase64) {
            // Decryption "succeeded" but produced empty/invalid data
            return "";
        }
        return result;
    } catch (e) {
        console.error("Decryption error", e);
        return ""; // Return empty string instead of original input to prevent JSON.parse crashes
    }
}


export default api;
