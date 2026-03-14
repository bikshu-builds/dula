import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    View, Text, ScrollView, TouchableOpacity,
    TextInput, ActivityIndicator, RefreshControl,
    StyleSheet, Alert, Image, Animated,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import api from '../../service/api';
import LoadingScreen from '../../components/LoadingScreen';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { io } from 'socket.io-client';
import { decryptMessage, encryptMessage } from '../../service/api';

const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL || 'http://localhost:5000';

// ─── Types ────────────────────────────────────────────────────────────────────
export interface Project {
    _id: string;
    projectId: string;
    projectName: string;
    websiteUrl: string;
    companyUrl?: string;
    createdAt: string;
    widgetConfig?: {
        logoUrl?: string;
        primaryColor?: string;
        theme?: string;
        headerText?: string;
        welcomeMessage?: string;
        position?: string;
    };
    snippets?: {
        studentSideWidget?: string;
    };
    unreadCount?: number;
}

// ─── Palette ──────────────────────────────────────────────────────────────────
const DARK_BLUE = '#0f2d5e';
const ACCENT = '#2563eb';

const themeColors: Record<string, string> = {
    modern: '#6366f1',
    classic: '#0f2d5e',
    minimal: '#374151',
    bold: '#dc2626',
};

const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

// ─── Main Component ───────────────────────────────────────────────────────────
export default function Products({ onChat }: { onChat?: (project: Project) => void }) {
    const router = useRouter();
    const [projects, setProjects] = useState<Project[]>([]);
    const [query, setQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const [productSocket, setProductSocket] = useState<any>(null);

    const fetchProjects = useCallback(async () => {
        try {
            const token = await AsyncStorage.getItem('adminToken');
            if (!token) return;
            const res = await api.get('/projects/all', {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.data.success) {
                setProjects(res.data.projects);

                // Join project rooms to receive real-time visibility of unreads
                if (productSocket) {
                    res.data.projects.forEach((p: Project) => {
                        const joinPayload = encryptMessage(JSON.stringify({ projectId: p.projectId }));
                        productSocket.emit('join_project', { token: joinPayload });
                    });
                }
            }
        } catch (e: any) {
            console.error('fetchProjects:', e?.response?.data || e.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [productSocket]);

    // Fetch projects once socket is ready
    useEffect(() => {
        if (productSocket) {
            fetchProjects();
        }
    }, [productSocket, fetchProjects]);

    // ── Socket Connection ─────────────────────────────────────────────────────
    useEffect(() => {
        let socket: any = null;

        const initSocket = async () => {
            const token = await AsyncStorage.getItem('adminToken');
            if (!token) return;

            socket = io(SOCKET_URL, {
                transports: ['websocket'],
                auth: { token }
            });

            socket.on('unread_count_update', (payload: any) => {
                if (!payload || !payload.token) return;
                try {
                    const data = JSON.parse(decryptMessage(payload.token));
                    setProjects(prev => prev.map(p => {
                        if (p.projectId === data.projectId) {
                            return { ...p, unreadCount: data.totalUnreadCount ?? data.unreadCount };
                        }
                        return p;
                    }));
                } catch (e) {
                    console.error('Failed to parse unread_count_update:', e);
                }
            });

            socket.on('new_message', (payload: any) => {
                if (!payload || !payload.token) return;
                try {
                    const msg = JSON.parse(decryptMessage(payload.token));
                    // New message arrived. We rely on 'unread_count_update' for the absolute count.
                    // The 'new_message' event here is mainly for list ordering or animations.
                } catch (e) {
                    console.error('Failed to parse new_message:', e);
                }
            });

            setProductSocket(socket);
        };

        initSocket();

        return () => {
            if (socket) socket.disconnect();
        };
    }, []);

    const onRefresh = () => { setRefreshing(true); fetchProjects(); };

    const handleDelete = (project: Project) => {
        Alert.alert(
            'Delete Product',
            `Remove "${project.projectName}" and all its data?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete', style: 'destructive',
                    onPress: async () => {
                        setDeletingId(project._id);
                        try {
                            const token = await AsyncStorage.getItem('adminToken');
                            await api.delete(`/projects/${project._id}`, {
                                headers: { Authorization: `Bearer ${token}` },
                            });
                            setProjects(prev => prev.filter(p => p._id !== project._id));
                        } catch (e: any) {
                            Alert.alert('Error', e?.response?.data?.message || 'Delete failed');
                        } finally {
                            setDeletingId(null);
                        }
                    },
                },
            ]
        );
    };

    const handleSnippet = (project: Project) => {
        const snippet = project.snippets?.studentSideWidget || 'No snippet available';
        Alert.alert(
            'Widget Snippet',
            snippet,
            [
                {
                    text: 'Copy',
                    onPress: async () => {
                        await Clipboard.setStringAsync(snippet);
                        Alert.alert('Copied', 'Snippet copied to clipboard!');
                    },
                },
                { text: 'Close', style: 'cancel' },
            ]
        );
    };

    const filtered = projects.filter(p =>
        p.projectName.toLowerCase().includes(query.toLowerCase()) ||
        p.websiteUrl.toLowerCase().includes(query.toLowerCase())
    );

    if (loading) return <LoadingScreen />;

    return (
        <View style={s.root}>
            {/* ── Header ──────────────────────────────────────────────────── */}
            <View style={s.header}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={s.accentBar} />
                    <View>
                        <Text style={s.title}>Products</Text>
                        <Text style={s.subtitle}>
                            {filtered.length} project{filtered.length !== 1 ? 's' : ''}
                        </Text>
                    </View>
                </View>
            </View>

            {/* ── Search ──────────────────────────────────────────────────── */}
            <View style={s.searchBox}>
                <Ionicons name="search-outline" size={16} color="#9ca3af" style={{ marginRight: 8 }} />
                <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search products…"
                    placeholderTextColor="#9ca3af"
                    style={s.searchInput}
                />
                {query.length > 0 && (
                    <TouchableOpacity onPress={() => setQuery('')}>
                        <Ionicons name="close-circle" size={16} color="#9ca3af" />
                    </TouchableOpacity>
                )}
            </View>

            {/* ── Cards ───────────────────────────────────────────────────── */}
            <ScrollView
                contentContainerStyle={s.grid}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ACCENT} />}
            >
                {filtered.length === 0 ? (
                    <View style={s.empty}>
                        <Ionicons name="cube-outline" size={52} color="#d1d5db" />
                        <Text style={s.emptyText}>No products found</Text>
                    </View>
                ) : (
                    filtered.map(project => (
                        <ProductCard
                            key={project._id}
                            project={project}
                            deleting={deletingId === project._id}
                            onDelete={() => handleDelete(project)}
                            onSnippet={() => handleSnippet(project)}
                            onChat={() => onChat?.(project)}
                            onEdit={() => router.push({ pathname: '/Admin/EditProduct', params: { id: project._id } })}
                        />
                    ))
                )}
                <View style={{ height: 24 }} />
            </ScrollView>
        </View>
    );
}

// ─── Product Card ──────────────────────────────────────────────────────────────
function ProductCard({
    project, deleting, onDelete, onSnippet, onChat, onEdit,
}: {
    project: Project;
    deleting: boolean;
    onDelete: () => void;
    onSnippet: () => void;
    onChat: () => void;
    onEdit: () => void;
}) {
    const [open, setOpen] = useState(false);
    const anim = useRef(new Animated.Value(0)).current;
    const rotate = useRef(new Animated.Value(0)).current;

    const toggle = () => {
        const toVal = open ? 0 : 1;
        Animated.parallel([
            Animated.spring(anim, { toValue: toVal, useNativeDriver: false, tension: 90, friction: 10 }),
            Animated.spring(rotate, { toValue: toVal, useNativeDriver: true, tension: 90, friction: 10 }),
        ]).start();
        setOpen(!open);
    };

    const maxHeight = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 130] });
    const arrowSpin = rotate.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });

    const primary = project.widgetConfig?.primaryColor || ACCENT;
    const theme = project.widgetConfig?.theme || 'modern';
    const themeColor = themeColors[theme] || ACCENT;

    return (
        <View style={c.card}>
            {/* ── Main row ─────────────────────────────────────────── */}
            <View style={c.row}>
                {/* Logo / Icon Wrapper */}
                <View style={{ position: 'relative', marginRight: 12 }}>
                    <View style={[c.logoBox, { backgroundColor: primary + '22' }]}>
                        {project.widgetConfig?.logoUrl ? (
                            <Image
                                source={{ uri: project.widgetConfig.logoUrl }}
                                style={c.logo}
                                resizeMode="contain"
                            />
                        ) : (
                            <Ionicons name="cube-outline" size={22} color={primary} />
                        )}
                    </View>

                    {/* Unread Badge (Sitting ON the icon) */}
                    {(project.unreadCount && project.unreadCount > 0) ? (
                        <View style={c.iconBadge}>
                            <Text style={c.iconBadgeTxt}>{project.unreadCount}</Text>
                        </View>
                    ) : null}
                </View>

                {/* Info */}
                <View style={c.info}>
                    <Text style={c.name} numberOfLines={1}>{project.projectName}</Text>
                    <Text style={c.url} numberOfLines={1}>{project.websiteUrl}</Text>
                    <View style={c.metaRow}>
                        <View style={[c.themeBadge, { backgroundColor: themeColor + '18' }]}>
                            <Text style={[c.themeText, { color: themeColor }]}>
                                {theme.toUpperCase()}
                            </Text>
                        </View>
                        <Text style={c.date}>{fmtDate(project.createdAt)}</Text>
                    </View>
                </View>

                {/* Arrow */}
                <TouchableOpacity onPress={toggle} style={c.arrowBtn} activeOpacity={0.7}>
                    <Animated.View style={{ transform: [{ rotate: arrowSpin }] }}>
                        <Ionicons name="chevron-up" size={20} color={DARK_BLUE} />
                    </Animated.View>
                </TouchableOpacity>
            </View>

            {/* ID bar */}
            <View style={c.idRow}>
                <Text style={c.idText} numberOfLines={1}>
                    ID: {project.projectId}
                </Text>
            </View>

            {/* ── Expandable actions ─────────────────────────────── */}
            <Animated.View style={[c.actionsWrap, { maxHeight, overflow: 'hidden' }]}>
                <View style={c.divider} />
                <View style={c.actionsRow}>

                    {/* Widget Snippet */}
                    <TouchableOpacity style={c.actionBtn} onPress={onSnippet} activeOpacity={0.8}>
                        <View style={[c.actionIcon, { backgroundColor: '#e0e7ff' }]}>
                            <Ionicons name="code-slash-outline" size={15} color={DARK_BLUE} />
                        </View>
                        <Text style={[c.actionTxt, { color: DARK_BLUE }]}>Snippet</Text>
                    </TouchableOpacity>

                    {/* Chats */}
                    <TouchableOpacity
                        style={[c.actionBtn, { position: 'relative' }]}
                        onPress={onChat}
                        activeOpacity={0.8}
                    >
                        <View style={[c.actionIcon, { backgroundColor: '#dcfce7' }]}>
                            <Ionicons name="chatbubbles-outline" size={15} color="#16a34a" />
                        </View>
                        <Text style={[c.actionTxt, { color: '#16a34a' }]}>Chats</Text>
                    </TouchableOpacity>

                    {/* Theme info */}
                    {/* Edit info */}
                    <TouchableOpacity
                        style={c.actionBtn}
                        onPress={onEdit}
                        activeOpacity={0.8}
                    >
                        <View style={[c.actionIcon, { backgroundColor: '#fef3c7' }]}>
                            <Ionicons name="pencil-outline" size={15} color="#d97706" />
                        </View>
                        <Text style={[c.actionTxt, { color: '#d97706' }]}>Edit</Text>
                    </TouchableOpacity>

                    {/* Delete */}
                    <TouchableOpacity style={c.actionBtn} onPress={onDelete} activeOpacity={0.8} disabled={deleting}>
                        <View style={[c.actionIcon, { backgroundColor: '#fee2e2' }]}>
                            {deleting
                                ? <ActivityIndicator size="small" color="#ef4444" />
                                : <Ionicons name="trash-outline" size={15} color="#ef4444" />
                            }
                        </View>
                        <Text style={[c.actionTxt, { color: '#ef4444' }]}>Delete</Text>
                    </TouchableOpacity>

                </View>
            </Animated.View>
        </View>
    );
}

// ─── Page styles ──────────────────────────────────────────────────────────────
const s = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#f4f6fa' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

    header: {
        flexDirection: 'row', alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16, paddingTop: 20, paddingBottom: 14,
    },
    accentBar: { width: 4, height: 24, borderRadius: 2, backgroundColor: ACCENT },
    title: { fontSize: 20, fontFamily: 'Geom-ExtraBold', color: DARK_BLUE },
    subtitle: { fontSize: 12, color: '#9ca3af', marginTop: 1, fontFamily: 'Geom-Regular' },

    searchBox: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: '#fff', borderRadius: 14,
        borderWidth: 1, borderColor: '#e5e7eb',
        paddingHorizontal: 14, paddingVertical: 10,
        marginHorizontal: 16, marginBottom: 14,
        elevation: 1,
    },
    searchInput: { flex: 1, fontSize: 13, color: '#111827', padding: 0, fontFamily: 'Geom-Regular' },

    grid: { paddingHorizontal: 16, gap: 12 },
    empty: { alignItems: 'center', paddingVertical: 60 },
    emptyText: { color: '#9ca3af', fontSize: 14, marginTop: 10, fontFamily: 'Geom-Regular' },
});

// ─── Card styles ──────────────────────────────────────────────────────────────
const c = StyleSheet.create({
    card: {
        backgroundColor: '#fff', borderRadius: 18,
        shadowColor: DARK_BLUE, shadowOpacity: 0.08,
        shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
        elevation: 3, overflow: 'hidden',
    },

    row: { flexDirection: 'row', alignItems: 'center', padding: 14 },

    logoBox: {
        width: 50, height: 50, borderRadius: 14,
        justifyContent: 'center', alignItems: 'center',
        overflow: 'hidden',
    },
    logo: { width: 46, height: 46, borderRadius: 12 },

    info: { flex: 1 },
    name: { fontSize: 14, fontFamily: 'Geom-Bold', color: '#111827' },
    url: { fontSize: 11, color: '#9ca3af', marginTop: 2, fontFamily: 'Geom-Regular' },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },

    themeBadge: {
        paddingHorizontal: 8, paddingVertical: 3,
        borderRadius: 20,
    },
    themeText: { fontSize: 9, fontFamily: 'Geom-Bold', letterSpacing: 0.5 },
    date: { fontSize: 10, color: '#9ca3af', fontFamily: 'Geom-Regular' },

    idRow: {
        paddingHorizontal: 14, paddingBottom: 10,
        marginTop: -6,
    },
    idText: { fontSize: 10, color: '#c4c4c4', fontFamily: 'Geom-Regular' },

    arrowBtn: {
        width: 36, height: 36, borderRadius: 18,
        backgroundColor: '#f0f4ff',
        justifyContent: 'center', alignItems: 'center',
        marginLeft: 8,
    },

    actionsWrap: { paddingHorizontal: 14, paddingBottom: 0 },
    divider: { height: 1, backgroundColor: '#f3f4f6', marginBottom: 10 },
    actionsRow: { flexDirection: 'row', justifyContent: 'space-around', paddingBottom: 14 },

    actionBtn: { alignItems: 'center', gap: 5 },
    actionIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    actionTxt: { fontSize: 10, fontFamily: 'Geom-SemiBold' },
    badgeWrap: {
        position: 'absolute',
        top: -6, right: 6,
        backgroundColor: '#ef4444',
        borderRadius: 10,
        minWidth: 18, height: 18,
        justifyContent: 'center', alignItems: 'center',
        paddingHorizontal: 4,
        borderWidth: 1, borderColor: '#fff'
    },
    badgeTxt: {
        color: '#fff', fontSize: 9, fontFamily: 'Geom-Bold'
    },
    iconBadge: {
        position: 'absolute',
        top: -6, right: -6,
        backgroundColor: '#ef4444',
        borderRadius: 10,
        minWidth: 20, height: 20,
        justifyContent: 'center', alignItems: 'center',
        paddingHorizontal: 4,
        borderWidth: 2, borderColor: '#fff',
        shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 3, elevation: 5,
        zIndex: 10,
    },
    iconBadgeTxt: {
        color: '#fff', fontSize: 9, fontFamily: 'Geom-Bold'
    }
});
