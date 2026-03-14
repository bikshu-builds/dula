import React, { useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity,
    StyleSheet, ActivityIndicator, Alert,
    KeyboardAvoidingView, Platform, ScrollView, Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../../service/api';
import { SupportUser } from './SupportUsers';

const DARK = '#0f2d5e';

interface Props {
    visible: boolean;
    onClose: () => void;
    onCreated: (user: SupportUser) => void;
}

export default function AddMemberModal({ visible, onClose, onCreated }: Props) {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPwd, setShowPwd] = useState(false);
    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const validate = () => {
        const e: Record<string, string> = {};
        if (!username.trim()) e.username = 'Name is required';
        if (!email.trim()) e.email = 'Email is required';
        else if (!/\S+@\S+\.\S+/.test(email)) e.email = 'Invalid email';
        if (!password) e.password = 'Password is required';
        else if (password.length < 8) e.password = 'Min. 8 characters';
        setErrors(e);
        return Object.keys(e).length === 0;
    };

    const handleSubmit = async () => {
        if (!validate()) return;
        setLoading(true);
        try {
            const token = await AsyncStorage.getItem('adminToken');
            const res = await api.post(
                '/support-users/create',
                { username: username.trim(), email: email.trim().toLowerCase(), password },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            if (res.data.success) {
                onCreated(res.data.supportUser);
                resetAndClose();
            }
        } catch (err: any) {
            Alert.alert('Error', err?.response?.data?.message || 'Something went wrong');
        } finally {
            setLoading(false);
        }
    };

    const resetAndClose = () => {
        setUsername(''); setEmail(''); setPassword('');
        setErrors({}); setShowPwd(false);
        onClose();
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={resetAndClose}
        >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={s.overlay}
            >
                {/* Tap-outside to close */}
                <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={resetAndClose} />

                {/* Card */}
                <View style={s.card}>

                    {/* ── Dark header banner ─────────────────────────── */}
                    <View style={s.banner}>
                        <View style={s.bannerIcon}>
                            <Ionicons name="person-add" size={24} color="#fff" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={s.bannerTitle}>Add Member</Text>
                            <Text style={s.bannerSub}>New support team member</Text>
                        </View>
                        <TouchableOpacity onPress={resetAndClose} style={s.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Ionicons name="close" size={18} color="rgba(255,255,255,0.75)" />
                        </TouchableOpacity>
                    </View>

                    {/* ── Form ───────────────────────────────────────── */}
                    <ScrollView
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={s.form}
                    >
                        {/* Full Name */}
                        <InputField
                            icon="person-outline"
                            label="Full Name"
                            placeholder="e.g. John Doe"
                            value={username}
                            onChangeText={v => { setUsername(v); setErrors(p => ({ ...p, username: '' })); }}
                            error={errors.username}
                            autoCapitalize="words"
                        />

                        {/* Email */}
                        <InputField
                            icon="mail-outline"
                            label="Email"
                            placeholder="email@example.com"
                            value={email}
                            onChangeText={v => { setEmail(v); setErrors(p => ({ ...p, email: '' })); }}
                            error={errors.email}
                            keyboardType="email-address"
                            autoCapitalize="none"
                        />

                        {/* Password */}
                        <InputField
                            icon="lock-closed-outline"
                            label="Password"
                            placeholder="Min. 8 characters"
                            value={password}
                            onChangeText={v => { setPassword(v); setErrors(p => ({ ...p, password: '' })); }}
                            error={errors.password}
                            secureTextEntry={!showPwd}
                            rightElement={
                                <TouchableOpacity onPress={() => setShowPwd(v => !v)}>
                                    <Ionicons name={showPwd ? 'eye-off-outline' : 'eye-outline'} size={16} color="#9ca3af" />
                                </TouchableOpacity>
                            }
                        />

                        {/* ── Buttons ────────────────────────────────── */}
                        <View style={s.btnRow}>
                            <TouchableOpacity style={s.cancelBtn} onPress={resetAndClose} activeOpacity={0.8}>
                                <Text style={s.cancelTxt}>Cancel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[s.submitBtn, loading && { opacity: 0.65 }]}
                                onPress={handleSubmit}
                                activeOpacity={0.85}
                                disabled={loading}
                            >
                                {loading
                                    ? <ActivityIndicator color="#fff" size="small" />
                                    : <Text style={s.submitTxt}>Create</Text>
                                }
                            </TouchableOpacity>
                        </View>
                    </ScrollView>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

// ─── Reusable input ───────────────────────────────────────────────────────────
function InputField({
    icon, label, placeholder, value, onChangeText,
    error, secureTextEntry, rightElement, keyboardType, autoCapitalize,
}: {
    icon: string; label: string; placeholder: string;
    value: string; onChangeText: (v: string) => void;
    error?: string; secureTextEntry?: boolean;
    rightElement?: React.ReactNode;
    keyboardType?: any; autoCapitalize?: any;
}) {
    return (
        <View style={f.wrap}>
            <Text style={f.label}>{label}</Text>
            <View style={[f.row, error ? f.rowErr : undefined]}>
                <Ionicons name={icon as any} size={15} color={error ? '#ef4444' : '#9ca3af'} style={{ marginRight: 9 }} />
                <TextInput
                    value={value}
                    onChangeText={onChangeText}
                    placeholder={placeholder}
                    placeholderTextColor="#c4c4c4"
                    style={f.input}
                    secureTextEntry={secureTextEntry}
                    keyboardType={keyboardType}
                    autoCapitalize={autoCapitalize}
                    autoCorrect={false}
                />
                {rightElement}
            </View>
            {error ? <Text style={f.err}>{error}</Text> : null}
        </View>
    );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.55)',
        paddingHorizontal: 20,
    },
    card: {
        width: '100%',
        backgroundColor: '#fff',
        borderRadius: 22,
        overflow: 'hidden',
        elevation: 28,
        shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 20,
    },

    // Dark banner
    banner: {
        backgroundColor: DARK,
        flexDirection: 'row', alignItems: 'center',
        paddingHorizontal: 18, paddingVertical: 18, gap: 14,
    },
    bannerIcon: {
        width: 44, height: 44, borderRadius: 22,
        backgroundColor: 'rgba(255,255,255,0.15)',
        borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center', alignItems: 'center',
    },
    bannerTitle: { fontSize: 17, fontFamily: 'Geom-ExtraBold', color: '#fff' },
    bannerSub: { fontSize: 11, color: 'rgba(255,255,255,0.55)', marginTop: 1, fontFamily: 'Geom-Regular' },
    closeBtn: {
        width: 30, height: 30, borderRadius: 15,
        backgroundColor: 'rgba(255,255,255,0.12)',
        justifyContent: 'center', alignItems: 'center',
    },

    form: { padding: 20 },

    btnRow: { flexDirection: 'row', gap: 10, marginTop: 20 },
    cancelBtn: {
        flex: 1, height: 48, borderRadius: 13,
        justifyContent: 'center', alignItems: 'center',
        backgroundColor: '#f3f4f6',
        borderWidth: 1, borderColor: '#e5e7eb',
    },
    cancelTxt: { fontSize: 14, fontFamily: 'Geom-SemiBold', color: '#374151' },
    submitBtn: {
        flex: 1.6, height: 48, borderRadius: 13,
        justifyContent: 'center', alignItems: 'center',
        backgroundColor: DARK,
        shadowColor: DARK, shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
    },
    submitTxt: { fontSize: 14, fontFamily: 'Geom-Bold', color: '#fff' },
});

const f = StyleSheet.create({
    wrap: { marginBottom: 14 },
    label: { fontSize: 12, fontFamily: 'Geom-SemiBold', color: '#374151', marginBottom: 7 },
    row: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: '#f9fafb', borderRadius: 12,
        borderWidth: 1.2, borderColor: '#e5e7eb',
        paddingHorizontal: 12, height: 48,
    },
    rowErr: { borderColor: '#ef4444', backgroundColor: '#fff5f5' },
    input: { flex: 1, fontSize: 14, color: '#111827', padding: 0, fontFamily: 'Geom-Regular' },
    err: { fontSize: 11, color: '#ef4444', marginTop: 4, marginLeft: 2, fontFamily: 'Geom-Regular' },
});
