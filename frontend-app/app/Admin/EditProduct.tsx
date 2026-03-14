import React, { useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity,
    StyleSheet, ActivityIndicator, Alert,
    KeyboardAvoidingView, Platform, ScrollView,
    Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useLocalSearchParams } from 'expo-router';
import api from '../../service/api';
import WidgetPreview, { ThemeKey } from '../../components/WidgetPreview';

const ACCENT = '#4f46e5';

const THEMES: { key: ThemeKey; label: string; color: string }[] = [
    { key: 'modern', label: 'Modern Crisp', color: '#4f46e5' },
    { key: 'classic', label: 'Classic Blue', color: '#0f2d5e' },
    { key: 'minimal', label: 'Minimal Grey', color: '#374151' },
    { key: 'bold', label: 'Bold Black', color: '#111827' },
];

const COLOR_PALETTE = [
    '#6366f1', '#4f46e5', '#2563eb', '#0f2d5e', '#374151',
    '#10b981', '#059669', '#f59e0b', '#d97706', '#ef4444',
    '#dc2626', '#ec4899', '#db2777', '#8b5cf6', '#7c3aed'
];

const TEXT_COLOR_PALETTE = [
    '#ffffff', '#000000', '#111827', '#374151', '#4b5563',
    '#6b7280', '#9ca3af', '#6366f1', '#2563eb', '#0f2d5e'
];

export default function EditProduct() {
    const router = useRouter();
    const params = useLocalSearchParams();
    const projectId = params.id as string;

    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(true);

    // ── Form State (all reactive — passed live to WidgetPreview) ─────────────
    const [projectName, setProjectName] = useState('');
    const [websiteUrl, setWebsiteUrl] = useState('');
    const [companyName, setCompanyName] = useState('My Company');
    const [selectedTheme, setSelectedTheme] = useState<ThemeKey>('modern');
    const [brandColor, setBrandColor] = useState('#4f46e5');
    const [headerText, setHeaderText] = useState('Talk with Support! 👋');
    const [headerTextColor, setHeaderTextColor] = useState('#ffffff');
    const [headerTextSize, setHeaderTextSize] = useState(16);
    const [welcomeMessage, setWelcomeMessage] = useState('Hi 👋 How can we help you?');
    const [position, setPosition] = useState('bottom-right');
    const [logoSize, setLogoSize] = useState(64);

    // Dropdown toggles
    const [showHeaderSizeDD, setShowHeaderSizeDD] = useState(false);
    const [showLogoSizeDD, setShowLogoSizeDD] = useState(false);
    const [showPositionDD, setShowPositionDD] = useState(false);

    const HEADER_SIZES = [10, 12, 14, 16, 18, 20, 22, 24];
    const LOGO_SIZES = [24, 32, 40, 48, 56, 64, 72, 80, 96];
    const POSITIONS = [
        { key: 'bottom-right', label: 'Bottom Right' },
        { key: 'bottom-left', label: 'Bottom Left' },
    ];

    const [logoUrl, setLogoUrl] = useState<string | null>(null);
    const [supportLogoUrl, setSupportLogoUrl] = useState<string | null>(null);
    const [logoLoading, setLogoLoading] = useState(false);
    const [supportLoadingLogo, setSupportLoadingLogo] = useState(false);

    // ── Fetch Existing Data ───────────────────────────────────────────────────
    React.useEffect(() => {
        if (!projectId) {
            Alert.alert('Error', 'No project ID provided');
            router.back();
            return;
        }

        const fetchProject = async () => {
            try {
                const token = await AsyncStorage.getItem('adminToken');
                const res = await api.get(`/projects/${projectId}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                if (res.data.success && res.data.project) {
                    const p = res.data.project;
                    const wc = p.widgetConfig || {};

                    setProjectName(p.projectName || '');
                    setWebsiteUrl(p.websiteUrl || '');
                    setCompanyName(wc.companyName || 'My Company');
                    setSelectedTheme(wc.theme || 'modern');
                    setBrandColor(wc.primaryColor || '#4f46e5');
                    setHeaderText(wc.headerText || 'Talk with Support! 👋');
                    setHeaderTextColor(wc.headerTextColor || '#ffffff');
                    setHeaderTextSize(wc.productNameSize ? parseInt(wc.productNameSize) : 16);
                    setWelcomeMessage(wc.welcomeMessage || 'Hi 👋 How can we help you?');
                    setPosition(wc.position || 'bottom-right');
                    setLogoSize(wc.logoParams?.size ? parseInt(wc.logoParams.size) : 64);
                    setLogoUrl(wc.logoUrl || null);
                    setSupportLogoUrl(wc.supportLogoUrl || null);
                }
            } catch (err) {
                console.error('Failed to load project:', err);
                Alert.alert('Error', 'Failed to load project data');
                router.back();
            } finally {
                setFetching(false);
            }
        };

        fetchProject();
    }, [projectId]);

    // ── Image Handling ────────────────────────────────────────────────────────
    const handlePickImage = async (type: 'logo' | 'support') => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
        });

        if (!result.canceled) {
            const asset = result.assets[0];
            const isLogo = type === 'logo';
            const setLoading = isLogo ? setLogoLoading : setSupportLoadingLogo;
            const setUrl = isLogo ? setLogoUrl : setSupportLogoUrl;

            setLoading(true);
            try {
                const formData = new FormData();
                // @ts-ignore - FormData expects string/blob but RN allows uri object
                formData.append('file', {
                    uri: asset.uri,
                    name: asset.fileName || `upload_${Date.now()}.jpg`,
                    type: asset.mimeType || 'image/jpeg',
                });

                const response = await api.post('/upload', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });

                if (response.data.success) {
                    setUrl(response.data.fileUrl);
                }
            } catch (error) {
                console.error('Upload failed:', error);
                Alert.alert('Error', 'Failed to upload image. Please try again.');
            } finally {
                setLoading(false);
            }
        }
    };

    // ── Submit ────────────────────────────────────────────────────────────────
    const handleSubmit = async () => {
        if (!projectName.trim() || !websiteUrl.trim()) {
            Alert.alert('Error', 'Project Name and Website URL are required');
            return;
        }
        setLoading(true);
        try {
            const token = await AsyncStorage.getItem('adminToken');
            await api.put(
                `/projects/${projectId}`,
                {
                    projectName: projectName.trim(),
                    websiteUrl: websiteUrl.trim(),
                    widgetConfig: {
                        theme: selectedTheme,
                        primaryColor: brandColor,
                        headerText,
                        headerTextColor,
                        productNameSize: String(headerTextSize),
                        welcomeMessage,
                        position,
                        companyName,
                        logoUrl,
                        supportLogoUrl,
                        logoParams: { size: String(logoSize), x: '0', y: '0' },
                    },
                },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            Alert.alert('Success', 'Product updated successfully');
            router.push({ pathname: '/Admin/Dashboard', params: { activeTab: 'products' } });
        } catch (err: any) {
            Alert.alert('Error', err?.response?.data?.message || 'Failed to update product');
        } finally {
            setLoading(false);
        }
    };

    if (fetching) {
        return (
            <View style={{ flex: 1, backgroundColor: '#F4F6F9', justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" color={ACCENT} />
            </View>
        );
    }

    // ─── UI ──────────────────────────────────────────────────────────────────
    return (
        <KeyboardAvoidingView
            style={{ flex: 1, backgroundColor: '#F4F6F9' }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            {/* Dynamic Header */}
            <View style={[s.pageHeader, { backgroundColor: brandColor }]}>
                <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
                    <Ionicons name="chevron-back" size={28} color="#fff" />
                </TouchableOpacity>
                <View style={s.headerCenter}>
                    <Text style={s.pageTitle}>Edit Product</Text>
                </View>
            </View>

            <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
                <View style={s.inner}>

                    {/* ── Theme Pills ──────────────────────────── */}
                    <Text style={s.section}>Select the theme</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pillRow}>
                        {THEMES.map(t => (
                            <TouchableOpacity
                                key={t.key}
                                onPress={() => { setSelectedTheme(t.key); setBrandColor(t.color); }}
                                style={[s.pill, selectedTheme === t.key && { backgroundColor: t.color, borderColor: t.color }]}
                            >
                                <Text style={[s.pillTxt, selectedTheme === t.key && { color: '#fff' }]}>{t.label}</Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>

                    {/* ── Live Preview ─────────────────────────── */}
                    <Text style={s.section}>Live Preview</Text>
                    <View style={[
                        s.previewFrame,
                        selectedTheme === 'bold' ? { backgroundColor: '#0f172a', borderColor: '#1e293b' } : { backgroundColor: '#fff' },
                        selectedTheme === 'minimal' && { borderColor: '#e2e8f0' },
                    ]}>
                        {/* Force re-render on theme/color change using key */}
                        <WidgetPreview
                            key={`${selectedTheme}-${brandColor}-${position}`}
                            theme={selectedTheme}
                            primaryColor={brandColor || '#4f46e5'}
                            headerText={headerText}
                            headerTextColor={headerTextColor || '#ffffff'}
                            headerTextSize={headerTextSize}
                            welcomeMessage={welcomeMessage}
                            companyName={companyName}
                            logoUrl={logoUrl}
                            logoSize={logoSize}
                            position={position}
                        />
                    </View>


                    {/* ── Form ─────────────────────────────────── */}
                    <Text style={[s.section, { marginTop: 12 }]}>Project Details</Text>

                    <Field label="Project Name" value={projectName} onChange={setProjectName} placeholder="My SaaS App" icon="briefcase-outline" />
                    <Field label="Website URL" value={websiteUrl} onChange={setWebsiteUrl} placeholder="https://example.com" icon="globe-outline" />
                    <Field label="Company Name" value={companyName} onChange={setCompanyName} placeholder="Acme Corp" icon="business-outline" />

                    {/* Brand colour */}
                    <View style={s.fieldWrap}>
                        <Text style={s.label}>Brand Color</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.paletteRow}>
                            {COLOR_PALETTE.map(c => (
                                <TouchableOpacity
                                    key={c}
                                    onPress={() => setBrandColor(c)}
                                    activeOpacity={0.8}
                                    style={[
                                        s.colorSwatch,
                                        { backgroundColor: c },
                                        brandColor === c && s.colorSwatchSelected
                                    ]}
                                >
                                    {brandColor === c && <Ionicons name="checkmark" size={14} color="#fff" />}
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                        <View style={s.cardInput}>
                            <View style={[s.colorSwatchPreview, { backgroundColor: brandColor }]} />
                            <TextInput
                                style={s.cardInputText}
                                value={brandColor}
                                onChangeText={v => { setBrandColor(v); }}
                                placeholder="#4f46e5"
                                placeholderTextColor="#B0B7C3"
                            />
                            <Ionicons name="color-palette-outline" size={18} color="#9CA3AF" />
                        </View>
                    </View>

                    {/* Header text colour */}
                    <View style={s.fieldWrap}>
                        <Text style={s.label}>Header Text Color</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.paletteRow}>
                            {TEXT_COLOR_PALETTE.map(c => (
                                <TouchableOpacity
                                    key={c}
                                    onPress={() => setHeaderTextColor(c)}
                                    activeOpacity={0.8}
                                    style={[
                                        s.colorSwatch,
                                        { backgroundColor: c, borderWidth: c === '#ffffff' ? 1 : 0, borderColor: '#e5e7eb' },
                                        headerTextColor === c && s.colorSwatchSelected
                                    ]}
                                >
                                    {headerTextColor === c && <Ionicons name="checkmark" size={14} color={c === '#ffffff' ? '#000' : '#fff'} />}
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                        <View style={s.cardInput}>
                            <View style={[s.colorSwatchPreview, { backgroundColor: headerTextColor, borderWidth: 1, borderColor: '#E5E7EB' }]} />
                            <TextInput
                                style={s.cardInputText}
                                value={headerTextColor}
                                onChangeText={setHeaderTextColor}
                                placeholder="#ffffff"
                                placeholderTextColor="#B0B7C3"
                            />
                            <Ionicons name="color-palette-outline" size={18} color="#9CA3AF" />
                        </View>
                    </View>

                    {/* Main header text */}
                    <View style={s.fieldWrap}>
                        <View style={s.rowSpace}>
                            <Text style={s.label}>Main Header Text</Text>
                            <View style={s.charBadge}>
                                <Text style={s.charBadgeTxt}>{headerText.length}/30</Text>
                            </View>
                        </View>
                        <View style={s.cardInput}>
                            <Ionicons name="text-outline" size={18} color="#9CA3AF" />
                            <TextInput
                                style={s.cardInputText}
                                value={headerText}
                                onChangeText={setHeaderText}
                                maxLength={30}
                                placeholder="Talk with Support! 👋"
                                placeholderTextColor="#B0B7C3"
                            />
                        </View>
                    </View>

                    {/* Header text size dropdown */}
                    <View style={s.fieldWrap}>
                        <Text style={s.label}>Header Text Size</Text>
                        <TouchableOpacity
                            style={s.cardInput}
                            activeOpacity={0.7}
                            onPress={() => setShowHeaderSizeDD(!showHeaderSizeDD)}
                        >
                            <Ionicons name="resize-outline" size={18} color="#9CA3AF" />
                            <Text style={s.cardInputText}>{headerTextSize}px</Text>
                            <Ionicons name={showHeaderSizeDD ? 'chevron-up' : 'chevron-down'} size={16} color="#9CA3AF" />
                        </TouchableOpacity>
                        {showHeaderSizeDD && (
                            <View style={s.ddOptions}>
                                {HEADER_SIZES.map(sz => (
                                    <TouchableOpacity
                                        key={sz}
                                        style={[s.ddOption, headerTextSize === sz && { backgroundColor: brandColor }]}
                                        onPress={() => { setHeaderTextSize(sz); setShowHeaderSizeDD(false); }}
                                    >
                                        <Text style={[s.ddOptionTxt, headerTextSize === sz && { color: '#fff' }]}>{sz}px</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}
                    </View>

                    {/* Logo picker */}
                    <View style={s.fieldWrap}>
                        <Text style={s.label}>Logo Image</Text>
                        <TouchableOpacity
                            style={s.fileCard}
                            activeOpacity={0.7}
                            onPress={() => handlePickImage('logo')}
                            disabled={logoLoading}
                        >
                            {logoLoading ? (
                                <ActivityIndicator color={ACCENT} style={{ marginRight: 12 }} />
                            ) : logoUrl ? (
                                <Image source={{ uri: logoUrl }} style={s.filePreview} />
                            ) : (
                                <View style={s.fileIconCircle}>
                                    <Ionicons name="cloud-upload-outline" size={22} color={ACCENT} />
                                </View>
                            )}
                            <View style={{ flex: 1 }}>
                                <Text style={s.fileCardTitle}>{logoUrl ? 'Change Logo' : 'Upload Logo'}</Text>
                                <Text style={s.fileCardSub}>PNG, JPG up to 2MB</Text>
                            </View>
                            {logoUrl ? (
                                <TouchableOpacity onPress={() => setLogoUrl(null)}>
                                    <Ionicons name="trash-outline" size={20} color="#EF4444" />
                                </TouchableOpacity>
                            ) : (
                                <Ionicons name="add-circle-outline" size={22} color="#9CA3AF" />
                            )}
                        </TouchableOpacity>
                    </View>

                    {/* Support logo picker */}
                    <View style={s.fieldWrap}>
                        <Text style={s.label}>Support Dashboard Logo</Text>
                        <TouchableOpacity
                            style={s.fileCard}
                            activeOpacity={0.7}
                            onPress={() => handlePickImage('support')}
                            disabled={supportLoadingLogo}
                        >
                            {supportLoadingLogo ? (
                                <ActivityIndicator color={ACCENT} style={{ marginRight: 12 }} />
                            ) : supportLogoUrl ? (
                                <Image source={{ uri: supportLogoUrl }} style={s.filePreview} />
                            ) : (
                                <View style={s.fileIconCircle}>
                                    <Ionicons name="image-outline" size={22} color={ACCENT} />
                                </View>
                            )}
                            <View style={{ flex: 1 }}>
                                <Text style={s.fileCardTitle}>{supportLogoUrl ? 'Change Support Logo' : 'Upload Support Logo'}</Text>
                                <Text style={s.fileCardSub}>PNG, JPG up to 2MB</Text>
                            </View>
                            {supportLogoUrl ? (
                                <TouchableOpacity onPress={() => setSupportLogoUrl(null)}>
                                    <Ionicons name="trash-outline" size={20} color="#EF4444" />
                                </TouchableOpacity>
                            ) : (
                                <Ionicons name="add-circle-outline" size={22} color="#9CA3AF" />
                            )}
                        </TouchableOpacity>
                    </View>

                    {/* Logo size dropdown */}
                    <View style={s.fieldWrap}>
                        <Text style={s.label}>Logo Size</Text>
                        <TouchableOpacity
                            style={s.cardInput}
                            activeOpacity={0.7}
                            onPress={() => setShowLogoSizeDD(!showLogoSizeDD)}
                        >
                            <Ionicons name="image-outline" size={18} color="#9CA3AF" />
                            <Text style={s.cardInputText}>{logoSize}px</Text>
                            <Ionicons name={showLogoSizeDD ? 'chevron-up' : 'chevron-down'} size={16} color="#9CA3AF" />
                        </TouchableOpacity>
                        {showLogoSizeDD && (
                            <View style={s.ddOptions}>
                                {LOGO_SIZES.map(sz => (
                                    <TouchableOpacity
                                        key={sz}
                                        style={[s.ddOption, logoSize === sz && { backgroundColor: brandColor }]}
                                        onPress={() => { setLogoSize(sz); setShowLogoSizeDD(false); }}
                                    >
                                        <Text style={[s.ddOptionTxt, logoSize === sz && { color: '#fff' }]}>{sz}px</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}
                    </View>

                    {/* Welcome message */}
                    <Field
                        label="Welcome Message"
                        value={welcomeMessage}
                        onChange={setWelcomeMessage}
                        placeholder="Hi 👋 How can we help you?"
                        icon="chatbubble-ellipses-outline"
                    />

                    {/* Position dropdown */}
                    <View style={s.fieldWrap}>
                        <Text style={s.label}>Widget Position</Text>
                        <TouchableOpacity
                            style={s.cardInput}
                            activeOpacity={0.7}
                            onPress={() => setShowPositionDD(!showPositionDD)}
                        >
                            <Ionicons name="locate-outline" size={18} color="#9CA3AF" />
                            <Text style={[s.cardInputText, { flex: 1 }]}>
                                {POSITIONS.find(p => p.key === position)?.label || 'Bottom Right'}
                            </Text>
                            <Ionicons name={showPositionDD ? 'chevron-up' : 'chevron-down'} size={16} color="#9CA3AF" />
                        </TouchableOpacity>
                        {showPositionDD && (
                            <View style={s.ddOptions}>
                                {POSITIONS.map(p => (
                                    <TouchableOpacity
                                        key={p.key}
                                        style={[s.ddOption, position === p.key && { backgroundColor: brandColor || ACCENT }]}
                                        onPress={() => { setPosition(p.key); setShowPositionDD(false); }}
                                    >
                                        <Text style={[s.ddOptionTxt, position === p.key && { color: '#fff' }]}>{p.label}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}
                    </View>

                    {/* Submit */}
                    <TouchableOpacity
                        style={[s.submitBtn, { backgroundColor: brandColor }]}
                        onPress={handleSubmit}
                        disabled={loading}
                        activeOpacity={0.85}
                    >
                        {loading
                            ? <ActivityIndicator color="#fff" />
                            : <>
                                <Ionicons name="save-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
                                <Text style={s.submitTxt}>Update Product</Text>
                            </>
                        }
                    </TouchableOpacity>

                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

// ─── Field helper ─────────────────────────────────────────────────────────────

function Field({ label, value, onChange, placeholder, icon }: {
    label: string; value: string;
    onChange?: (v: string) => void;
    placeholder?: string;
    icon?: string;
}) {
    return (
        <View style={s.fieldWrap}>
            <Text style={s.label}>{label}</Text>
            <View style={s.cardInput}>
                {icon && <Ionicons name={icon as any} size={18} color="#9CA3AF" />}
                <TextInput
                    style={s.cardInputText}
                    value={value}
                    onChangeText={onChange}
                    placeholder={placeholder}
                    placeholderTextColor="#B0B7C3"
                />
            </View>
        </View>
    );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
    pageHeader: { height: 80, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 20 },
    backBtn: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'flex-start' },
    headerCenter: { flex: 1, alignItems: 'center', marginRight: 44 },
    pageTitle: { fontSize: 18, fontFamily: 'Geom-ExtraBold', color: '#fff' },

    scroll: { paddingVertical: 12, paddingHorizontal: 20 },
    inner: { maxWidth: 600, alignSelf: 'center', width: '100%' },

    section: { fontSize: 18, fontFamily: 'Geom-ExtraBold', color: '#111827', textAlign: 'center', marginBottom: 16 },

    // Pills
    pillRow: { gap: 6, marginBottom: 16, paddingHorizontal: 2 },
    pill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, borderWidth: 1.5, borderColor: '#E5E7EB', backgroundColor: '#fff', minWidth: 64, alignItems: 'center' },
    pillTxt: { fontSize: 11, fontFamily: 'Geom-Bold', color: '#374151' },

    // Preview frame
    previewFrame: {
        width: '100%', maxWidth: 360, height: 520,
        borderRadius: 14, alignSelf: 'center', overflow: 'hidden',
        borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#fff',
        shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 10, elevation: 5,
        marginBottom: 6,
    },

    // ── Card‑style input fields ──
    fieldWrap: { marginBottom: 14 },
    label: { fontSize: 11, fontFamily: 'Geom-SemiBold', color: '#6B7280', marginBottom: 5, textTransform: 'uppercase', letterSpacing: 0.5 },
    cardInput: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8F9FB',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 10,
        borderWidth: 1,
        borderColor: '#ECEEF2',
    },
    cardInputText: {
        flex: 1,
        fontSize: 13,
        color: '#111827',
        fontFamily: 'Geom-Medium',
    },

    rowSpace: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
    charBadge: { backgroundColor: '#EEF2FF', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 },
    charBadgeTxt: { fontSize: 9, fontFamily: 'Geom-SemiBold', color: ACCENT },

    // ── Colour picker row ──
    paletteRow: { gap: 10, marginBottom: 10, paddingHorizontal: 2 },
    colorSwatch: {
        width: 36, height: 36, borderRadius: 10,
        justifyContent: 'center', alignItems: 'center',
    },
    colorSwatchSelected: {
        borderWidth: 2, borderColor: '#fff',
        shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 5, elevation: 6,
    },
    colorSwatchPreview: { width: 30, height: 30, borderRadius: 8 },

    // ── Dropdown options ──
    ddOptions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 8,
        backgroundColor: '#F8F9FB',
        borderRadius: 12,
        padding: 10,
        borderWidth: 1,
        borderColor: '#ECEEF2',
    },
    ddOption: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        minWidth: 48,
        alignItems: 'center',
    },
    ddOptionTxt: { fontSize: 11, fontFamily: 'Geom-SemiBold', color: '#374151' },

    // ── File upload card ──
    fileCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8F9FB',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 12,
        gap: 10,
        borderWidth: 1.5,
        borderColor: '#ECEEF2',
        borderStyle: 'dashed',
    },
    fileIconCircle: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#EEF2FF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    filePreview: {
        width: 36,
        height: 36,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#ECEEF2',
    },
    fileCardTitle: { fontSize: 13, fontFamily: 'Geom-SemiBold', color: '#374151' },
    fileCardSub: { fontSize: 10, fontFamily: 'Geom-Regular', color: '#9CA3AF', marginTop: 1 },

    // ── Submit ──
    submitBtn: {
        height: 48,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        flexDirection: 'row',
        marginTop: 20,
        marginBottom: 30,
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 8,
        elevation: 5,
    },
    submitTxt: { color: '#fff', fontSize: 15, fontFamily: 'Geom-Bold' },
});
