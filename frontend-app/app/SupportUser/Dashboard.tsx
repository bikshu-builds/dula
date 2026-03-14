import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Animated, Dimensions, Keyboard, Modal, FlatList, TouchableWithoutFeedback, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { decryptMessage, encryptMessage } from '../../service/api';
import LoadingScreen from '../../components/LoadingScreen';
import SupportChatScreen from '../../components/SupportChatScreen';
import Sidebar from '../../components/Sidebar';
import api from '../../service/api';
import { io } from 'socket.io-client';
import { Ionicons } from '@expo/vector-icons';

const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL || 'http://localhost:5000';

// Helper to format notification timestamp
const formatNotificationTime = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - new Date(date).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    // Older than a week, show date
    return new Date(date).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
    });
};

// Helper to format duration in minutes to readable string
const formatDuration = (mins: number): string => {
    if (!mins || mins <= 0) return '—';
    if (mins < 1) return `${Math.round(mins * 60)}s`;

    if (mins < 60) return `${Math.round(mins)}m`;

    const hours = Math.floor(mins / 60);
    const remainingMins = Math.round(mins % 60);

    if (hours < 24) {
        return remainingMins > 0 ? `${hours}h ${remainingMins}m` : `${hours}h`;
    }

    const days = Math.floor(hours / 24);
    const remainingHours = hours % 24;
    return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`;
};

// ─── Home Route ─────────────────────────────────────────────────────────────
const HomeRoute = ({ user, stats, selectedPeriod, onPeriodChange, products, refreshing, onRefresh }: { user: any, stats: any, selectedPeriod: string, onPeriodChange: (p: string) => void, products: any[], refreshing: boolean, onRefresh: () => void }) => {
    const periods = [
        { label: 'All Time', value: 'all' },
        { label: 'Today', value: 'today' },
        { label: 'Yesterday', value: 'yesterday' },
    ];

    const StatCard = ({ label, value, subLabel, icon, color }: any) => (
        <View className="bg-white p-4 rounded-3xl shadow-sm border border-gray-100 flex-1 min-w-[45%] mb-4 mx-1">
            <View className="flex-row justify-between items-start mb-2">
                <Text className="text-gray-400 text-[10px] font-geomBold uppercase">{label}</Text>
                <Ionicons name={icon} size={16} color={color} />
            </View>
            <Text className="text-2xl font-geomBold text-gray-800">{value}</Text>
            <Text className="text-[#94a3b8] text-[10px] font-geomRegular">{subLabel}</Text>
        </View>
    );

    const TrendChart = ({ data, color, label }: { data: number[], color: string, label: string }) => {
        if (!data || data.length === 0) return null;
        const max = Math.max(...data, 1);
        const height = 80;

        return (
            <View className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 mb-6">
                <View className="flex-row justify-between items-center mb-4">
                    <Text className="text-sm font-geomBold text-gray-600 uppercase tracking-tight">{label}</Text>
                    <View className="flex-row items-center">
                        <View className="w-2 h-2 rounded-full mr-2" style={{ backgroundColor: color }} />
                        <Text className="text-[10px] font-geomMedium text-gray-400">Past 12 Days</Text>
                    </View>
                </View>
                <View className="flex-row items-end justify-between h-[80px]">
                    {data.map((val, i) => (
                        <View key={i} className="items-center flex-1">
                            <View
                                style={{
                                    height: (val / max) * height,
                                    backgroundColor: color,
                                    opacity: 0.8
                                }}
                                className="w-1.5 rounded-full"
                            />
                        </View>
                    ))}
                </View>
            </View>
        );
    };

    const overallDailyVolume = useMemo(() => {
        if (!stats?.topProjects) return Array(12).fill(0);
        return stats.topProjects.reduce((acc: number[], p: any) => {
            const vol = p.dailyVolume || Array(12).fill(0);
            return acc.map((v, i) => v + (vol[i] || 0));
        }, Array(12).fill(0));
    }, [stats]);

    // Merge products with their stats for per-product chat counts
    const productsWithStats = useMemo(() => {
        if (!products || products.length === 0 || !stats?.topProjects) {
            return [];
        }

        return products.map(p => {
            const projectId = String(p.project.projectId);
            let projectStats = stats.topProjects.find((s: any) => String(s.projectId) === projectId);

            // If no match by projectId, try matching by project name (case-insensitive)
            if (!projectStats && p.project.projectName) {
                const productName = p.project.projectName.toLowerCase();
                projectStats = stats.topProjects.find((s: any) =>
                    s.name && String(s.name).toLowerCase() === productName
                );
            }

            return {
                ...p,
                stats: projectStats || {
                    chatsReceived: 0,
                    resolved: 0,
                    pending: 0,
                    transferred: 0,
                    assisted: 0
                }
            };
        });
    }, [products, stats?.topProjects]);

    return (
        <ScrollView
            className="flex-1 px-4 pt-2"
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6366f1" />}
        >
            <View className="mb-6">
                <View className="flex-row justify-between items-start">
                    <View>
                        <Text className="text-3xl font-geomBold text-gray-800">My Dashboard</Text>
                        <Text className="text-gray-400 font-geomMedium">Welcome back, {user?.username}</Text>
                    </View>
                    <View className="bg-indigo-50 px-3 py-1 rounded-full border border-indigo-100 flex-row items-center">
                        <Ionicons name="apps-outline" size={14} color="#6366f1" />
                        <Text className="ml-1.5 text-[10px] font-geomBold text-indigo-600">Monitoring {products.length} Active Products</Text>
                    </View>
                </View>
            </View>

            {/* Period Selector */}
            <View className="flex-row mb-6 bg-white p-1 rounded-2xl border border-gray-100">
                {periods.map((p) => (
                    <TouchableOpacity
                        key={p.value}
                        onPress={() => onPeriodChange(p.value)}
                        className={`flex-1 py-2 px-3 rounded-xl items-center ${selectedPeriod === p.value ? 'bg-blue-600' : 'bg-transparent'}`}
                    >
                        <Text className={`text-xs font-geomBold ${selectedPeriod === p.value ? 'text-white' : 'text-gray-500'}`}>
                            {p.label}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* Stats Grid */}
            <View className="flex-row flex-wrap -mx-1 mb-2">
                <StatCard
                    label="Total Chats"
                    value={stats?.overall?.totalInbound || 0}
                    subLabel="Total inbound"
                    icon="chatbubbles-outline"
                    color="#6366f1"
                />
                <StatCard
                    label="Resolved"
                    value={stats?.overall?.resolved || 0}
                    subLabel="By me"
                    icon="checkmark-circle-outline"
                    color="#22c55e"
                />
                <StatCard
                    label="Assisted"
                    value={stats?.overall?.assisted || 0}
                    subLabel="Active + Historical"
                    icon="people-outline"
                    color="#10b981"
                />
                <StatCard
                    label="Unresolved"
                    value={stats?.overall?.pending || 0}
                    subLabel="Assigned but Open"
                    icon="time-outline"
                    color="#ef4444"
                />
                <StatCard
                    label="Transferred"
                    value={stats?.overall?.transferred || 0}
                    subLabel="Sent away"
                    icon="swap-horizontal-outline"
                    color="#f59e0b"
                />
                <StatCard
                    label="Avg. Rating"
                    value={`${(stats?.overall?.avgRating || 0).toFixed(1)} / 5`}
                    subLabel="Satisfaction score"
                    icon="star-outline"
                    color="#eab308"
                />
            </View>

            {/* Per-Product Chat Counts */}
            {productsWithStats.length > 0 && (
                <View className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 mb-6">
                    <Text className="text-lg font-geomBold text-gray-800 mb-4">Chats by Product</Text>
                    <View className="flex-row flex-wrap -mx-1.5">
                        {productsWithStats.map(({ project, stats }) => (
                            <View key={project.projectId} className="flex-1 min-w-[48%] mb-3 mx-1.5">
                                <View className="bg-gradient-to-br from-indigo-50 to-purple-50 p-4 rounded-2xl border border-indigo-100">
                                    <Text className="text-sm font-geomBold text-gray-800 mb-2" numberOfLines={1}>
                                        {project.projectName}
                                    </Text>
                                    <View className="flex-row items-center justify-between">
                                        <View>
                                            <Text className="text-2xl font-geomBold text-indigo-600">
                                                {stats.chatsReceived || 0}
                                            </Text>
                                            <Text className="text-[10px] font-geomMedium text-gray-400">Total Chats</Text>
                                        </View>
                                        <View className="items-end">
                                            <View className="flex-row items-center">
                                                <View className="w-2 h-2 rounded-full bg-green-500 mr-1" />
                                                <Text className="text-xs font-geomMedium text-gray-600">
                                                    {stats.resolved || 0} resolved
                                                </Text>
                                            </View>
                                            <View className="flex-row items-center mt-1">
                                                <View className="w-2 h-2 rounded-full bg-red-400 mr-1" />
                                                <Text className="text-xs font-geomMedium text-gray-600">
                                                    {stats.pending || 0} pending
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                </View>
                            </View>
                        ))}
                    </View>
                </View>
            )}

            {/* Trend Chart */}
            <TrendChart
                label="Activity Volume Trend"
                data={overallDailyVolume}
                color="#6366f1"
            />

            <View className="flex-row flex-wrap -mx-1 mb-6">
                <StatCard
                    label="Pickup Speed"
                    value={formatDuration(stats?.overall?.avgPickupTime || 0)}
                    subLabel="First reply speed"
                    icon="flash-outline"
                    color="#8b5cf6"
                />
                <StatCard
                    label="Resolved Speed"
                    value={formatDuration(stats?.overall?.avgResolutionTime || 0)}
                    subLabel="Start to closure"
                    icon="timer-outline"
                    color="#3b82f6"
                />
            </View>

            <View className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 mt-2 mb-10">
                <Text className="text-lg font-geomBold text-gray-800 mb-2">Quick Info</Text>
                <Text className="text-gray-500 font-geomRegular leading-5">
                    Your performance metrics are updated in real-time. Select a product from the sidebar navigation to manage active conversations.
                </Text>
            </View>
        </ScrollView>
    );
};

// ─── Profile Route ──────────────────────────────────────────────────────────
const ProfileRoute = ({ user, handleLogout }: { user: any, handleLogout: () => void }) => (
    <View className="flex-1 bg-[#f4f6fa] p-6">
        <Text className="text-3xl font-geomBold text-gray-800 mb-6">Profile</Text>
        {user ? (
            <View className="bg-white p-5 rounded-3xl shadow-sm mb-6 border border-gray-100">
                <View className="flex-row items-center mb-4">
                    <View className="w-16 h-16 rounded-full bg-indigo-50 items-center justify-center mr-4">
                        <Text className="text-2xl font-geomBold text-indigo-600">
                            {user.username?.[0]?.toUpperCase()}
                        </Text>
                    </View>
                    <View>
                        <Text className="text-xl font-geomBold text-gray-800">{user.username}</Text>
                        <Text className="text-gray-400 font-geomRegular">{user.email}</Text>
                    </View>
                </View>
                <View className="bg-indigo-50 self-start px-4 py-1.5 rounded-full border border-indigo-100">
                    <Text className="text-indigo-700 font-geomBold text-xs uppercase">{user.role || 'SUPPORT'}</Text>
                </View>
            </View>
        ) : null}

        <View className="mt-auto">
            <TouchableOpacity
                onPress={handleLogout}
                className="bg-red-50 border border-red-200 p-4 rounded-2xl items-center flex-row justify-center gap-2"
            >
                <Ionicons name="log-out-outline" size={20} color="#ef4444" />
                <Text className="text-red-600 font-geomBold">Logout</Text>
            </TouchableOpacity>
        </View>
    </View>
);

export default function SupportDashboard() {
    const router = useRouter();
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [products, setProducts] = useState<any[]>([]);
    const [activeTab, setActiveTab] = useState('home');
    const [productUnreads, setProductUnreads] = useState<Record<string, number>>({});
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    // Notification state
    const [showNotifications, setShowNotifications] = useState(false);
    const [notifications, setNotifications] = useState<any[]>([]);
    const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
    const [lastSelectedChatId, setLastSelectedChatId] = useState<string | null>(null);

    // Activity Popup state
    const [popupNotification, setPopupNotification] = useState<any>(null);
    const popupAnim = useRef(new Animated.Value(-100)).current;

    // Stats state
    const [stats, setStats] = useState<any>(null);
    const [statsLoading, setStatsLoading] = useState(false);
    const [selectedPeriod, setSelectedPeriod] = useState('all');
    const [refreshing, setRefreshing] = useState(false);

    const socketRef = useRef<any>(null);

    useEffect(() => {
        loadUser();
        return () => {
            if (socketRef.current) socketRef.current.disconnect();
        };
    }, []);

    const loadUser = async () => {
        try {
            const encryptedUser = await AsyncStorage.getItem('supportUser');
            if (!encryptedUser) {
                router.replace('/SupportUser/Login');
                return;
            }

            const decryptedUserStr = decryptMessage(encryptedUser);
            if (decryptedUserStr) {
                const userData = JSON.parse(decryptedUserStr);
                setUser(userData);
                initSocket(userData);
                fetchStats(userData._id, selectedPeriod);
            }
        } catch (error) {
            console.error('Error loading user data:', error);
            router.replace('/SupportUser/Login');
        } finally {
            setLoading(false);
        }
    };

    const initSocket = async (userData: any) => {
        const token = await AsyncStorage.getItem('supportUserToken');
        if (!token) return;

        const socket = io(SOCKET_URL, {
            transports: ['websocket'],
            auth: { token }
        });

        socket.on('unread_count_update', (payload: any) => {
            if (!payload || !payload.token) return;
            try {
                const data = JSON.parse(decryptMessage(payload.token));
                // Only update if it's a project-level total update
                if (data.projectId && (data.totalUnreadCount !== undefined || data.countType === 'project')) {
                    setProductUnreads(prev => ({
                        ...prev,
                        [data.projectId]: data.totalUnreadCount ?? data.unreadCount ?? 0
                    }));
                }
            } catch (e) {
                console.error('Failed to parse unread_count_update in SupportDashboard:', e);
            }
        });

        // Listen for assignment-related notifications
        socket.on('assign_chat_ack', (payload: any) => {
            if (!payload || !payload.token) return;
            try {
                const data = JSON.parse(decryptMessage(payload.token));
                addNotification({
                    id: `assign_${Date.now()}`,
                    type: 'assign_chat',
                    title: 'Chat Assigned',
                    body: `Chat ${data.chatId?.slice(-6)} has been assigned to you`,
                    chatId: data.chatId,
                    timestamp: new Date(),
                    read: false,
                    raw: data
                });
            } catch (e) {
                console.error('Failed to parse assign_chat_ack:', e);
            }
        });


        socket.on('transfer_request', (payload: any) => {
            if (!payload || !payload.token) return;
            try {
                const data = JSON.parse(decryptMessage(payload.token));
                addNotification({
                    id: `transfer_${Date.now()}`,
                    type: 'transfer_request',
                    title: 'Transfer Request',
                    body: `${data.fromName || 'Support Agent'} wants to transfer chat ${data.chatId?.slice(-6)} to you`,
                    chatId: data.chatId,
                    projectId: data.projectId,
                    timestamp: new Date(),
                    read: false,
                    raw: data
                });
            } catch (e) {
                console.error('Failed to parse transfer_request:', e);
            }

        });

        socket.on('transfer_accepted', (payload: any) => {
            if (!payload || !payload.token) return;
            try {
                const data = JSON.parse(decryptMessage(payload.token));
                addNotification({
                    id: `transfer_accepted_${Date.now()}`,
                    type: 'transfer_accepted',
                    title: 'Transfer Accepted',
                    body: `Chat ${data.chatId?.slice(-6)} transfer was accepted`,
                    chatId: data.chatId,
                    projectId: data.projectId,
                    timestamp: new Date(),
                    read: false,
                    raw: data
                });
            } catch (e) {
                console.error('Failed to parse transfer_accepted:', e);
            }
        });

        socket.on('transfer_rejected', (payload: any) => {
            if (!payload || !payload.token) return;
            try {
                const data = JSON.parse(decryptMessage(payload.token));
                addNotification({
                    id: `transfer_rejected_${Date.now()}`,
                    type: 'transfer_rejected',
                    title: 'Transfer Rejected',
                    body: `Chat ${data.chatId?.slice(-6)} transfer was rejected`,
                    chatId: data.chatId,
                    projectId: data.projectId,
                    timestamp: new Date(),
                    read: false,
                    raw: data
                });
            } catch (e) {
                console.error('Failed to parse transfer_rejected:', e);
            }
        });

        socket.on('chat_status_changed', (payload: any) => {
            if (!payload || !payload.token) return;
            try {
                const data = JSON.parse(decryptMessage(payload.token));
                const statusText = data.status === 'resolved' ? 'resolved' : 'reopened';
                addNotification({
                    id: `status_${Date.now()}`,
                    type: 'chat_status_changed',
                    title: 'Chat Status Changed',
                    body: `Chat ${data.chatId?.slice(-6)} has been ${statusText}`,
                    chatId: data.chatId,
                    projectId: data.projectId,
                    timestamp: new Date(),
                    read: false,
                    raw: data
                });
            } catch (e) {
                console.error('Failed to parse chat_status_changed:', e);
            }
        });

        socket.on('new_message', (payload: any) => {
            if (!payload || !payload.token) return;
            try {
                const msg = JSON.parse(decryptMessage(payload.token));
                // Only add notification if message is NOT from current user (support)
                const currentUserId = userData._id;
                if (msg.senderId !== currentUserId && msg.senderType !== 'support') {
                    addNotification({
                        id: `msg_${msg._id}`,
                        type: 'new_message',
                        title: 'New Message',
                        body: `New message in chat ${msg.chatId?.slice(-6)}`,
                        chatId: msg.chatId,
                        projectId: msg.projectId,
                        timestamp: new Date(msg.createdAt),
                        read: false,
                        raw: msg
                    });
                }
            } catch (e) {
                console.error('Failed to parse new_message in notification handler:', e);
            }
        });

        socketRef.current = socket;
        // Fetch products AFTER socket is initialized so we can join rooms
        fetchProducts(userData._id, socket);
    };

    // Calculate total unread notifications across all projects
    const totalNotificationUnread = useMemo(() => {
        return Object.values(productUnreads).reduce((sum, count) => sum + (count || 0), 0);
    }, [productUnreads]);

    const fetchNotifications = useCallback(async () => {
        try {
            const token = await AsyncStorage.getItem('supportUserToken');
            if (!token) return;

            const res = await api.get('/support-users/notifications', {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (res.data.success) {
                const decryptedData = decryptMessage(res.data.data);
                if (decryptedData) {
                    const newNotifications = JSON.parse(decryptedData);

                    // Map backend notifications to frontend format
                    const formatted = newNotifications.map((n: any) => ({
                        id: n._id,
                        type: n.type,
                        title: n.title,
                        body: n.body,
                        chatId: n.chatId,
                        projectId: n.projectId,
                        timestamp: new Date(n.createdAt),
                        read: n.read
                    }));

                    setNotifications(formatted);
                    setUnreadNotificationCount(formatted.filter((n: any) => !n.read).length);
                }
            }
        } catch (error) {
            console.error('Error fetching notifications:', error);
        }
    }, []);

    useEffect(() => {
        if (user) {
            fetchNotifications();
            const interval = setInterval(fetchNotifications, 1000); // 1-second polling
            return () => clearInterval(interval);
        }
    }, [user, fetchNotifications]);

    const addNotification = (notification: any) => {
        setNotifications(prev => {
            const exists = prev.some(n => n.id === notification.id);
            if (exists) return prev;
            return [notification, ...prev].slice(0, 100);
        });
        setUnreadNotificationCount(prev => prev + 1);

        // Show popup
        setPopupNotification(notification);
        Animated.sequence([
            Animated.timing(popupAnim, { toValue: 20, duration: 500, useNativeDriver: true }),
            Animated.delay(4000),
            Animated.timing(popupAnim, { toValue: -100, duration: 500, useNativeDriver: true })
        ]).start(() => setPopupNotification(null));
    };

    const markNotificationAsRead = async (notificationId: string) => {
        try {
            const token = await AsyncStorage.getItem('supportUserToken');
            if (token) {
                await api.post('/support-users/notifications/read',
                    { notificationIds: [notificationId] },
                    { headers: { Authorization: `Bearer ${token}` } }
                );
            }
        } catch (e) {
            console.error("Failed to mark notification as read on backend:", e);
        }

        setNotifications(prev =>
            prev.map(n => n.id === notificationId ? { ...n, read: true } : n)
        );
        setUnreadNotificationCount(prev => Math.max(0, prev - 1));
    };

    const markAllNotificationsAsRead = async () => {
        try {
            const token = await AsyncStorage.getItem('supportUserToken');
            if (token) {
                await api.post('/support-users/notifications/read',
                    {}, // Empty body marks all as read
                    { headers: { Authorization: `Bearer ${token}` } }
                );
            }
        } catch (e) {
            console.error("Failed to mark all notifications as read on backend:", e);
        }

        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
        setUnreadNotificationCount(0);
    };

    const handleNotificationPress = (notification: any) => {
        markNotificationAsRead(notification.id);

        if (notification.chatId) {
            setLastSelectedChatId(notification.chatId);
            if (notification.projectId) {
                setActiveTab(`product_${notification.projectId}`);
            } else {
                const project = products.find(p => p.project.projectId === activeProductKey || true);
                if (project) setActiveTab(`product_${project.project.projectId}`);
            }
        }

        setShowNotifications(false);
        setPopupNotification(null);
    };

    const handleAcceptTransfer = (notification: any) => {
        if (!socketRef.current || !notification.chatId || !notification.projectId) return;

        const payload = {
            chatId: notification.chatId,
            projectId: notification.projectId
        };
        const token = encryptMessage(JSON.stringify(payload));
        socketRef.current.emit('accept_transfer', { token });

        // Mark as read on backend & local
        markNotificationAsRead(notification.id);

        // Switch to the chat
        setLastSelectedChatId(notification.chatId);
        setActiveTab(`product_${notification.projectId}`);
        setShowNotifications(false);
        setPopupNotification(null);
    };

    const handleRejectTransfer = (notification: any) => {
        if (!socketRef.current || !notification.chatId || !notification.projectId) return;

        const payload = {
            chatId: notification.chatId,
            projectId: notification.projectId
        };
        const token = encryptMessage(JSON.stringify(payload));
        socketRef.current.emit('reject_transfer', { token });

        // Mark as read on backend & local
        markNotificationAsRead(notification.id);
    };

    const fetchStats = async (userId: string, period: string) => {
        try {
            setStatsLoading(true);
            const token = await AsyncStorage.getItem('supportUserToken');
            if (!token) return;

            const res = await api.get(`/support-users/${userId}/stats?period=${period}`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (res.data.success) {
                // Compute overall stats from product-specific stats if backend doesn't provide them at top level
                // The provided backend code seems to return `stats` which contains topProjects and totalAssignedProducts
                // Wait, looking at supportUserController.js lines 471-800...
                // It returns { success: true, stats: { totalAssignedProducts, topProjects: [...] } }
                // Let me double check the exact response structure.

                const statsData = res.data.stats;

                // If the backend returns products/topProjects, let's aggregate them for the "Overall" view
                if (statsData.topProjects && statsData.topProjects.length > 0) {
                    const aggregated = statsData.topProjects.reduce((acc: any, p: any) => ({
                        totalInbound: acc.totalInbound + (p.chatsReceived || 0),
                        transferred: acc.transferred + (p.transferred || 0),
                        assisted: acc.assisted + (p.assisted || 0),
                        resolved: acc.resolved + (p.resolved || 0),
                        pending: acc.pending + (p.pending || 0),
                        totalRating: acc.totalRating + ((p.avgRating || 0) * (p.ratingCount || 0)),
                        totalRatingCount: acc.totalRatingCount + (p.ratingCount || 0),
                        totalPickupTime: acc.totalPickupTime + ((p.avgPickupTime || 0) * (p.resolved || 0)),
                        totalResolutionTime: acc.totalResolutionTime + ((p.avgResolutionTime || 0) * (p.resolved || 0)),
                    }), {
                        totalInbound: 0,
                        transferred: 0,
                        assisted: 0,
                        resolved: 0,
                        pending: 0,
                        totalRating: 0,
                        totalRatingCount: 0,
                        totalPickupTime: 0,
                        totalResolutionTime: 0
                    });

                    setStats({
                        ...statsData,
                        overall: {
                            ...aggregated,
                            avgRating: aggregated.totalRatingCount > 0 ? aggregated.totalRating / aggregated.totalRatingCount : 0,
                            avgPickupTime: aggregated.resolved > 0 ? aggregated.totalPickupTime / aggregated.resolved : 0,
                            avgResolutionTime: aggregated.resolved > 0 ? aggregated.totalResolutionTime / aggregated.resolved : 0,
                        }
                    });
                } else {
                    setStats(statsData);
                }
            }
        } catch (error) {
            console.error('Error fetching stats:', error);
        } finally {
            setStatsLoading(false);
        }
    };

    const handlePeriodChange = (period: string) => {
        setSelectedPeriod(period);
        if (user?._id) {
            fetchStats(user._id, period);
        }
    };

    const fetchProducts = async (userId: string, socket: any) => {
        try {
            const token = await AsyncStorage.getItem('supportUserToken');
            if (!token) return;

            const res = await api.get(`/project-assignments/support-user/${userId}/projects`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (res.data.success) {
                setProducts(res.data.projects);

                // Join product rooms
                if (socket) {
                    res.data.projects.forEach((p: any) => {
                        const joinPayload = encryptMessage(JSON.stringify({ projectId: p.project.projectId }));
                        socket.emit('join_project', { token: joinPayload });
                    });
                }
            }
        } catch (error) {
            console.error('Error fetching products:', error);
        }
    };

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        if (user?._id) {
            await Promise.all([
                fetchProducts(user._id, socketRef.current),
                fetchStats(user._id, selectedPeriod)
            ]);
            await fetchNotifications();
        }
        setRefreshing(false);
    }, [user, selectedPeriod]);

    const handleLogout = async () => {
        await AsyncStorage.removeItem('supportUserToken');
        await AsyncStorage.removeItem('supportUser');
        router.replace('/SupportUser/Login');
    };

    if (loading) return <LoadingScreen />;

    // Build unread record
    const navUnreads: Record<string, number> = {};
    products.forEach(p => {
        navUnreads[`product_${p.project.projectId}`] = p.project.unreadCount || 0;
    });

    // Also update from socket updates
    Object.keys(productUnreads).forEach(pid => {
        navUnreads[`product_${pid}`] = productUnreads[pid];
    });

    const isProductTab = activeTab.startsWith('product_');
    const activeProductKey = isProductTab ? activeTab.replace('product_', '') : null;
    const activeAssignment = products.find(p => p.project.projectId === activeProductKey);
    const activeProduct = activeAssignment?.project;

    return (
        <SafeAreaView className="flex-1 bg-[#f4f6fa]">
            {/* Header with Hamburger & Notification Bell */}
            {!isProductTab && (
                <View className="flex-row items-center justify-between p-4 bg-white border-b border-gray-100">
                    <View className="flex-row items-center">
                        <TouchableOpacity
                            onPress={() => setIsSidebarOpen(true)}
                            className="w-10 h-10 items-center justify-center bg-gray-50 rounded-xl"
                        >
                            <Ionicons name="menu-outline" size={24} color="#1e293b" />
                        </TouchableOpacity>
                        <Text className="ml-4 text-lg font-geomBold text-gray-800">
                            {activeTab === 'home' ? 'Dashboard' : (activeTab === 'profile' ? 'Profile' : 'Chats')}
                        </Text>
                    </View>

                    {/* Notification Bell */}
                    <TouchableOpacity
                        onPress={() => setShowNotifications(!showNotifications)}
                        className="relative p-2"
                        style={{ marginRight: 8 }}
                    >
                        <Ionicons name="notifications-outline" size={24} color="#64748b" />
                        {unreadNotificationCount > 0 && (
                            <View
                                className="absolute -top-1 -right-1 bg-red-500 rounded-full items-center justify-center"
                                style={{
                                    minWidth: 18,
                                    height: 18,
                                    paddingHorizontal: 4,
                                    borderWidth: 2,
                                    borderColor: '#fff'
                                }}
                            >
                                <Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>
                                    {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                                </Text>
                            </View>
                        )}
                    </TouchableOpacity>
                </View>
            )}

            <View className="flex-1">
                {activeTab === 'home' && (
                    <HomeRoute
                        user={user}
                        stats={stats}
                        selectedPeriod={selectedPeriod}
                        onPeriodChange={handlePeriodChange}
                        products={products}
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                    />
                )}
                {activeTab === 'profile' && <ProfileRoute user={user} handleLogout={handleLogout} />}
                {isProductTab && activeProduct && (
                    <SupportChatScreen
                        projectId={activeProduct.projectId}
                        projectName={activeProduct.projectName}
                        onBack={() => setActiveTab('home')}
                        initialChatId={lastSelectedChatId || undefined}
                    />
                )}
            </View>

            <Sidebar
                isOpen={isSidebarOpen}
                onClose={() => setIsSidebarOpen(false)}
                user={user}
                handleLogout={handleLogout}
                products={products}
                activeTab={activeTab}
                onSelectProduct={(pid) => setActiveTab(`product_${pid}`)}
                onSelectHome={() => setActiveTab('home')}
                onSelectProfile={() => setActiveTab('profile')}
                unreadCounts={navUnreads}
            />

            {/* Notification Dropdown Modal */}
            {showNotifications && (
                <Modal
                    visible={showNotifications}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setShowNotifications(false)}
                >
                    <TouchableWithoutFeedback onPress={() => setShowNotifications(false)}>
                        <View className="flex-1 bg-black/50">
                            <TouchableWithoutFeedback>
                                <View className="bg-white rounded-t-3xl mt-16 mx-4 max-h-[70%] shadow-2xl">
                                    {/* Header */}
                                    <View className="flex-row items-center justify-between p-4 border-b border-gray-100">
                                        <Text className="text-lg font-geomBold text-gray-800">
                                            Notifications
                                            {unreadNotificationCount > 0 && (
                                                <Text className="text-gray-500"> ({unreadNotificationCount} unread)</Text>
                                            )}
                                        </Text>
                                        {unreadNotificationCount > 0 && (
                                            <TouchableOpacity onPress={markAllNotificationsAsRead}>
                                                <Text className="text-blue-600 font-geomMedium text-sm">
                                                    Mark all read
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>

                                    {/* Notification List */}
                                    {notifications.length === 0 ? (
                                        <View className="py-16 items-center">
                                            <Ionicons name="notifications-off-outline" size={48} color="#d1d5db" />
                                            <Text className="mt-4 text-gray-500 font-geomRegular">No notifications yet</Text>
                                        </View>
                                    ) : (
                                        <FlatList
                                            data={notifications}
                                            keyExtractor={(item) => item.id}
                                            showsVerticalScrollIndicator={false}
                                            renderItem={({ item }) => (
                                                <TouchableOpacity
                                                    className={`p-4 border-b border-gray-50 ${!item.read ? 'bg-blue-50/50' : 'bg-white'}`}
                                                    onPress={() => handleNotificationPress(item)}
                                                >
                                                    <View className="flex-row items-start">
                                                        {/* Icon */}
                                                        <View className="mr-3 mt-1">
                                                            {item.type === 'new_message' && (
                                                                <Ionicons name="chatbubble-outline" size={20} color="#6366f1" />
                                                            )}
                                                            {item.type === 'assign_chat' && (
                                                                <Ionicons name="person-add-outline" size={20} color="#10b981" />
                                                            )}
                                                            {item.type === 'transfer_request' && (
                                                                <Ionicons name="arrow-forward-outline" size={20} color="#f59e0b" />
                                                            )}
                                                            {item.type === 'transfer_accepted' && (
                                                                <Ionicons name="checkmark-circle-outline" size={20} color="#22c55e" />
                                                            )}
                                                            {item.type === 'transfer_rejected' && (
                                                                <Ionicons name="close-circle-outline" size={20} color="#ef4444" />
                                                            )}
                                                            {item.type === 'chat_status_changed' && (
                                                                <Ionicons name="sync-outline" size={20} color="#8b5cf6" />
                                                            )}
                                                            {!['new_message', 'assign_chat', 'transfer_request', 'transfer_accepted', 'transfer_rejected', 'chat_status_changed'].includes(item.type) && (
                                                                <Ionicons name="notifications-outline" size={20} color="#64748b" />
                                                            )}
                                                        </View>

                                                        {/* Content */}
                                                        <View className="flex-1">
                                                            <Text className={`font-geomMedium text-gray-800 ${!item.read ? 'font-bold' : ''}`}>
                                                                {item.title}
                                                            </Text>
                                                            <Text className="text-gray-500 text-sm mt-1 font-geomRegular">
                                                                {item.body}
                                                            </Text>

                                                            {item.type === 'transfer_request' && !item.read && (
                                                                <View className="flex-row mt-3 gap-2">
                                                                    <TouchableOpacity
                                                                        onPress={() => handleAcceptTransfer(item)}
                                                                        className="bg-blue-600 px-4 py-1.5 rounded-lg"
                                                                    >
                                                                        <Text className="text-white font-geomBold text-xs">Accept</Text>
                                                                    </TouchableOpacity>
                                                                    <TouchableOpacity
                                                                        onPress={() => handleRejectTransfer(item)}
                                                                        className="bg-gray-100 px-4 py-1.5 rounded-lg"
                                                                    >
                                                                        <Text className="text-gray-600 font-geomBold text-xs">Decline</Text>
                                                                    </TouchableOpacity>
                                                                </View>
                                                            )}

                                                            <Text className="text-gray-400 text-xs mt-2 font-geomRegular">
                                                                {formatNotificationTime(item.timestamp)}
                                                            </Text>
                                                        </View>

                                                        {/* Unread indicator & Mark as Read icon */}
                                                        <View className="items-center justify-center ml-2">
                                                            {!item.read && (
                                                                <>
                                                                    <TouchableOpacity
                                                                        onPress={() => markNotificationAsRead(item.id)}
                                                                        className="p-1 mb-1"
                                                                    >
                                                                        <Ionicons name="checkmark-done-outline" size={18} color="#3b82f6" />
                                                                    </TouchableOpacity>
                                                                    <View className="w-2 h-2 rounded-full bg-blue-500" />
                                                                </>
                                                            )}
                                                        </View>
                                                    </View>
                                                </TouchableOpacity>
                                            )}
                                        />
                                    )}
                                </View>
                            </TouchableWithoutFeedback>
                        </View>
                    </TouchableWithoutFeedback>
                </Modal>
            )}
            {/* In-App Notification Popup */}
            {popupNotification && (
                <Animated.View
                    style={{
                        position: 'absolute',
                        top: 0,
                        left: 20,
                        right: 20,
                        zIndex: 9999,
                        transform: [{ translateY: popupAnim }]
                    }}
                >
                    <TouchableOpacity
                        activeOpacity={0.9}
                        onPress={() => handleNotificationPress(popupNotification)}
                        className="bg-white p-4 rounded-2xl shadow-2xl border border-gray-100 flex-row items-center"
                    >
                        <View className="w-10 h-10 bg-indigo-50 rounded-full items-center justify-center mr-3">
                            <Ionicons
                                name={
                                    popupNotification.type === 'new_message' ? 'chatbubble' :
                                        popupNotification.type === 'transfer_request' ? 'arrow-forward' :
                                            'notifications'
                                }
                                size={20}
                                color="#6366f1"
                            />
                        </View>
                        <View className="flex-1">
                            <Text className="font-geomBold text-gray-800 text-sm" numberOfLines={1}>
                                {popupNotification.title}
                            </Text>
                            <Text className="font-geomRegular text-gray-500 text-xs" numberOfLines={1}>
                                {popupNotification.body}
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={() => setPopupNotification(null)}
                            className="ml-2 p-1"
                        >
                            <Ionicons name="close" size={20} color="#94a3b8" />
                        </TouchableOpacity>
                    </TouchableOpacity>
                </Animated.View>
            )}
        </SafeAreaView>
    );
}
