import React, { useEffect, useRef, useState } from 'react';
import {
    View, Text, TouchableOpacity,
} from 'react-native';
import LoadingScreen from '../../components/LoadingScreen';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { decryptMessage, encryptMessage } from '../../service/api';
import { Ionicons } from '@expo/vector-icons';
import BottomNav, { TabKey, FabActionKey } from '../../components/AdminBottomNav';
import AdminHome from './Home';
import SupportUsers from './SupportUsers';
import AddMemberModal from './AddMember';
import Products from './Products';
import AdminChatScreen from '../../components/AdminChatScreen';
import { SupportUser } from './SupportUsers';
import { Project } from './Products';
import { io } from 'socket.io-client';
import api from '../../service/api';

const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL || 'http://localhost:5000';

// ─── Placeholder ──────────────────────────────────────────────────────────────
function PlaceholderScreen({ title, icon }: { title: string; icon: string }) {
    return (
        <View className="flex-1 items-center justify-center">
            <Ionicons name={icon as any} size={56} color="#d1d5db" />
            <Text className="text-gray-400 text-lg mt-4 font-geomMedium">{title}</Text>
            <Text className="text-gray-300 text-sm mt-1 font-geomRegular">Coming soon</Text>
        </View>
    );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function AdminDashboard() {
    const router = useRouter();
    const params = useLocalSearchParams();
    const [admin, setAdmin] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<TabKey>((params.activeTab as TabKey) || 'dashboard');

    // Add Member modal
    const [showAddMember, setShowAddMember] = useState(false);
    const [newUser, setNewUser] = useState<SupportUser | null>(null);


    // Chat screen for a product
    const [chatProject, setChatProject] = useState<Project | null>(null);

    // Unread count management
    const [projectUnreads, setProjectUnreads] = useState<Record<string, number>>({});
    const totalUnread = Object.values(projectUnreads).reduce((a, b) => a + b, 0);

    useEffect(() => { loadAdmin(); fetchInitialUnreads(); }, []);

    const [dashboardSocket, setDashboardSocket] = useState<any>(null);

    // ── Global Socket for Unread Counts ──────────────────────────────────────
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
                    setProjectUnreads(prev => ({
                        ...prev,
                        [data.projectId]: data.totalUnreadCount ?? data.unreadCount ?? 0
                    }));
                } catch (e) {
                    console.error('Failed to parse unread_count_update in Dashboard:', e);
                }
            });

            socket.on('new_message', (payload: any) => {
                if (!payload || !payload.token) return;
                try {
                    const msg = JSON.parse(decryptMessage(payload.token));
                    // New message arrived. We rely on 'unread_count_update' for the absolute count.
                    // The 'new_message' event here is mainly for potential list sorting or feedback.
                } catch (e) {
                    console.error('Failed to parse new_message in Dashboard:', e);
                }
            });

            setDashboardSocket(socket);
        };

        if (admin) {
            initSocket();
        }

        return () => {
            if (socket) socket.disconnect();
        };
    }, [admin]);

    const fetchInitialUnreads = async () => {
        try {
            const token = await AsyncStorage.getItem('adminToken');
            if (!token) return;
            const res = await api.get('/projects/all');
            if (res.data.success) {
                const unreads: Record<string, number> = {};
                res.data.projects.forEach((p: Project) => {
                    unreads[p.projectId] = p.unreadCount || 0;
                });
                setProjectUnreads(unreads);

                // Join all project rooms so we actually receive the global updates
                if (dashboardSocket) {
                    res.data.projects.forEach((p: Project) => {
                        const joinPayload = encryptMessage(JSON.stringify({ projectId: p.projectId }));
                        dashboardSocket.emit('join_project', { token: joinPayload });
                    });
                }
            }
        } catch (e) {
            console.error('fetchInitialUnreads error:', e);
        }
    };

    // Trigger join once socket is ready
    useEffect(() => {
        if (dashboardSocket) {
            fetchInitialUnreads();
        }
    }, [dashboardSocket]);


    // Watch for params changes to switch tabs without full reload
    useEffect(() => {
        if (params.activeTab) {
            setActiveTab(params.activeTab as TabKey);
        }
    }, [params.activeTab]);

    const loadAdmin = async () => {
        try {
            const encryptedAdmin = await AsyncStorage.getItem('admin');
            if (!encryptedAdmin) {
                router.replace('/Admin/Login');
                return;
            }
            const decryptedStr = decryptMessage(encryptedAdmin);
            if (decryptedStr) {
                setAdmin(JSON.parse(decryptedStr));
            } else {
                // Decryption failed or returned empty (e.g. incompatible GCM format)
                console.warn('Incompatible session format detected, logging out...');
                await handleLogout();
            }
        } catch (error) {
            console.error('Error loading admin data:', error);
            await handleLogout();
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        await AsyncStorage.removeItem('adminToken');
        await AsyncStorage.removeItem('admin');
        router.replace('/Admin/Login');
    };

    const handleFabAction = (key: FabActionKey) => {
        if (key === 'addMember') {
            setActiveTab('users');
            setShowAddMember(true);
        }
        if (key === 'addProduct') {
            router.push('/Admin/NewProduct');
        }
    };

    const handleMemberCreated = (user: SupportUser) => {
        setNewUser(user);
        setShowAddMember(false);
    };

    if (loading) return <LoadingScreen />;

    return (
        <SafeAreaView className="flex-1 bg-[#f4f6fa]">
            {/* ── Chat Screen (replaces all content) ────────────────────────── */}
            {chatProject ? (
                <AdminChatScreen
                    projectId={chatProject.projectId}
                    projectName={chatProject.projectName}
                    onBack={() => setChatProject(null)}
                />
            ) : (
                <>
                    {/* ── Screen content ────────────────────────────────────────── */}
                    {activeTab === 'dashboard' && <AdminHome />}
                    {activeTab === 'users' && (
                        <SupportUsers
                            key={newUser?._id ?? 'initial'}
                            onAddMember={() => setShowAddMember(true)}
                        />
                    )}
                    {activeTab === 'products' && (
                        <Products
                            onChat={(project) => setChatProject(project)}
                        />
                    )}
                    {activeTab === 'profile' && (
                        <View className="flex-1 p-6">
                            <Text className="text-3xl font-geomBold text-gray-800 mb-6">Profile</Text>
                            {admin && (
                                <View className="bg-white p-5 rounded-2xl mb-4" style={{ elevation: 3 }}>
                                    <Text className="text-lg font-geomBold text-gray-800">{admin.username}</Text>
                                    <Text className="text-gray-400 font-geomRegular">{admin.email}</Text>
                                    <View className="mt-3 self-start bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200">
                                        <Text className="text-indigo-700 text-xs font-geomBold uppercase">
                                            {admin.role || 'ADMIN'}
                                        </Text>
                                    </View>
                                </View>
                            )}
                            <TouchableOpacity
                                onPress={handleLogout}
                                className="bg-red-50 border border-red-200 p-4 rounded-2xl items-center"
                            >
                                <Text className="text-red-600 font-geomBold">Logout</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                onPress={() => router.push('/this-route-does-not-exist' as any)}
                                className="mt-3 bg-indigo-50 border border-indigo-200 p-4 rounded-2xl items-center flex-row justify-center"
                                style={{ gap: 8 }}
                            >
                                <Ionicons name="alert-circle-outline" size={18} color="#6366f1" />
                                <Text className="text-indigo-600 font-geomBold">Test Not Found Page</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* ── Bottom Nav ────────────────────────────────────────────── */}
                    <BottomNav
                        activeTab={activeTab}
                        onTabPress={setActiveTab}
                        onFabAction={handleFabAction}
                        unreadCounts={{
                            products: totalUnread
                        }}
                    />
                </>
            )}

            {/* ── Add Member Modal ────────────────────────────────────────────── */}
            <AddMemberModal
                visible={showAddMember}
                onClose={() => setShowAddMember(false)}
                onCreated={handleMemberCreated}
            />

        </SafeAreaView>
    );
}
