import React, { useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity,
    StyleSheet, ActivityIndicator, Alert,
    KeyboardAvoidingView, Platform, ScrollView, Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../../service/api';
import { Project } from './Products';

const DARK = '#0f2d5e';
const ACCENT = '#2563eb';

const THEMES = [
    { key: 'modern', label: 'Modern', color: '#6366f1' },
    { key: 'classic', label: 'Classic', color: '#0f2d5e' },
    { key: 'minimal', label: 'Minimal', color: '#374151' },
    { key: 'bold', label: 'Bold', color: '#dc2626' },
] as const;

const COLOR_PALETTE = [
    '#6366f1', '#4f46e5', '#2563eb', '#0f2d5e', '#374151',
    '#10b981', '#059669', '#f59e0b', '#d97706', '#ef4444',
    '#dc2626', '#ec4899', '#db2777', '#8b5cf6', '#7c3aed'
];

interface Props {
    visible: boolean;
    onClose: () => void;
    onCreated: (project: Project) => void;
}

export default function AddProductModal({ visible, onClose, onCreated }: Props) {
    const [projectName, setProjectName] = useState('');
    const [websiteUrl, setWebsiteUrl] = useState('');
    const [companyUrl, setCompanyUrl] = useState('');
    const [selectedTheme, setSelectedTheme] = useState<'modern' | 'classic' | 'minimal' | 'bold'>('modern');
    const [primaryColor, setPrimaryColor] = useState('#6366f1');
    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const validate = () => {
        const e: Record<string, string> = {};
        if (!projectName.trim()) e.projectName = 'Product name is required';
        if (!websiteUrl.trim()) e.websiteUrl = 'Website URL is required';
        else if (!websiteUrl.startsWith('http')) e.websiteUrl = 'Must start with http:// or https://';
        setErrors(e);
        return Object.keys(e).length === 0;
    };

    const handleSubmit = async () => {
        if (!validate()) return;
        setLoading(true);
        try {
            const token = await AsyncStorage.getItem('adminToken');
            const res = await api.post(
                '/projects/create',
                {
                    projectName: projectName.trim(),
                    websiteUrl: websiteUrl.trim(),
                    companyUrl: companyUrl.trim() || undefined,
                    widgetConfig: {
                        theme: selectedTheme,
                        primaryColor,
                    },
                },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            if (res.data.success) {
                onCreated(res.data.project);
                resetAndClose();
            }
        } catch (err: any) {
            Alert.alert('Error', err?.response?.data?.message || 'Something went wrong');
        } finally {
            setLoading(false);
        }
    };

    const resetAndClose = () => {
        setProjectName(''); setWebsiteUrl(''); setCompanyUrl('');
        setSelectedTheme('modern'); setPrimaryColor('#6366f1');
        setErrors({});
        onClose();
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={resetAndClose}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={s.overlay}
            >
                {/* Tap-outside to close */}
                <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={resetAndClose} />

                {/* Card */}
                <View style={s.card}>

                    {/* ── Dark header ─────────────────────────────── */}
                    <View style={s.banner}>
                        <View style={s.bannerIcon}>
                            <Ionicons name="cube" size={22} color="#fff" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={s.bannerTitle}>Add Product</Text>
                            <Text style={s.bannerSub}>Create a new chat widget project</Text>
                        </View>
                        <TouchableOpacity onPress={resetAndClose} style={s.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Ionicons name="close" size={18} color="rgba(255,255,255,0.75)" />
                        </TouchableOpacity>
                    </View>

                    {/* ── Form ────────────────────────────────────── */}
                    <ScrollView
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={s.form}
                    >
                        {/* Product Name */}
                        <InputField
                            icon="cube-outline"
                            label="Product Name"
                            placeholder="e.g. My SaaS App"
                            value={projectName}
                            onChangeText={v => { setProjectName(v); setErrors(p => ({ ...p, projectName: '' })); }}
                            error={errors.projectName}
                            autoCapitalize="words"
                        />

                        {/* Website URL */}
                        <InputField
                            icon="globe-outline"
                            label="Website URL"
                            placeholder="https://example.com"
                            value={websiteUrl}
                            onChangeText={v => { setWebsiteUrl(v); setErrors(p => ({ ...p, websiteUrl: '' })); }}
                            error={errors.websiteUrl}
                            keyboardType="url"
                            autoCapitalize="none"
                        />

                        {/* Company URL (optional) */}
                        <InputField
                            icon="business-outline"
                            label="Company URL (optional)"
                            placeholder="https://company.com"
                            value={companyUrl}
                            onChangeText={setCompanyUrl}
                            keyboardType="url"
                            autoCapitalize="none"
                        />

                        {/* Theme picker */}
                        <Text style={s.sectionLabel}>Widget Theme</Text>
                        <View style={s.themeRow}>
                            {THEMES.map(t => (
                                <TouchableOpacity
                                    key={t.key}
                                    onPress={() => { setSelectedTheme(t.key); setPrimaryColor(t.color); }}
                                    activeOpacity={0.8}
                                    style={[
                                        s.themeChip,
                                        selectedTheme === t.key && { borderColor: t.color, backgroundColor: t.color + '15' },
                                    ]}
                                >
                                    <View style={[s.themeDot, { backgroundColor: t.color }]} />
                                    <Text style={[
                                        s.themeChipTxt,
                                        selectedTheme === t.key && { color: t.color, fontFamily: 'Geom-Bold' },
                                    ]}>
                                        {t.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {/* Color Palette */}
                        <Text style={s.sectionLabel}>Brand Color</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.paletteRow}>
                            {COLOR_PALETTE.map(c => (
                                <TouchableOpacity
                                    key={c}
                                    onPress={() => setPrimaryColor(c)}
                                    activeOpacity={0.8}
                                    style={[
                                        s.colorSwatch,
                                        { backgroundColor: c },
                                        primaryColor === c && s.colorSwatchSelected
                                    ]}
                                >
                                    {primaryColor === c && <Ionicons name="checkmark" size={12} color="#fff" />}
                                </TouchableOpacity>
                            ))}
                        </ScrollView>

                        {/* ── Buttons ─────────────────────────────── */}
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
                                    : <Text style={s.submitTxt}>Create Product</Text>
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
    error, keyboardType, autoCapitalize,
}: {
    icon: string; label: string; placeholder: string;
    value: string; onChangeText: (v: string) => void;
    error?: string; keyboardType?: any; autoCapitalize?: any;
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
                    keyboardType={keyboardType}
                    autoCapitalize={autoCapitalize}
                    autoCorrect={false}
                />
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

    sectionLabel: {
        fontSize: 12, fontFamily: 'Geom-SemiBold',
        color: '#374151', marginBottom: 10, marginTop: 4,
    },
    themeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
    themeChip: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingHorizontal: 12, paddingVertical: 7,
        borderRadius: 20, borderWidth: 1.5, borderColor: '#e5e7eb',
        backgroundColor: '#f9fafb',
    },
    themeDot: { width: 8, height: 8, borderRadius: 4 },
    themeChipTxt: { fontSize: 12, fontFamily: 'Geom-Medium', color: '#374151' },

    paletteRow: { gap: 8, paddingBottom: 15 },
    colorSwatch: {
        width: 32, height: 32, borderRadius: 16,
        justifyContent: 'center', alignItems: 'center',
        borderWidth: 2, borderColor: 'transparent',
    },
    colorSwatchSelected: {
        borderColor: '#fff',
        shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 4, elevation: 4,
    },

    btnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
    cancelBtn: {
        flex: 1, height: 48, borderRadius: 13,
        justifyContent: 'center', alignItems: 'center',
        backgroundColor: '#f3f4f6',
        borderWidth: 1, borderColor: '#e5e7eb',
    },
    cancelTxt: { fontSize: 14, fontFamily: 'Geom-SemiBold', color: '#374151' },
    submitBtn: {
        flex: 1.8, height: 48, borderRadius: 13,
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
