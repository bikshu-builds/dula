import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    View, Text, ScrollView, TouchableOpacity,
    TextInput, ActivityIndicator, RefreshControl,
    StyleSheet, Alert, Animated, Modal, Image,
} from 'react-native';
import LoadingScreen from '../../components/LoadingScreen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import api from '../../service/api';

// ─── Types ────────────────────────────────────────────────────────────────────
export interface SupportUser {
    _id: string;
    username: string;
    email: string;
    role: string;
    isActive: boolean;
    createdAt: string;
}

export interface Project {
    _id: string;
    projectId: string;
    projectName: string;
    websiteUrl: string;
    logoUrl?: string;
    assignmentId?: string;
}

interface Props {
    onAddMember?: () => void;
}

// ─── Palette ──────────────────────────────────────────────────────────────────
const DARK_BLUE = '#0f2d5e';
const ACCENT = '#2563eb';

const avatarColors = ['#0f2d5e'];
const avatarColor = (n: string) => {
    let h = 0;
    for (let i = 0; i < n.length; i++) h = (h + n.charCodeAt(i)) % avatarColors.length;
    return avatarColors[h];
};
const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

// ─── Main Component ───────────────────────────────────────────────────────────
export default function SupportUsers({ onAddMember }: Props) {
    const [users, setUsers] = useState<SupportUser[]>([]);
    const [query, setQuery] = useState('');
    const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive'>('all');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [togglingId, setTogglingId] = useState<string | null>(null);
    const [editingUser, setEditingUser] = useState<SupportUser | null>(null);
    const [assigningUser, setAssigningUser] = useState<SupportUser | null>(null);

    const fetchUsers = useCallback(async () => {
        try {
            const token = await AsyncStorage.getItem('adminToken');
            if (!token) return;
            const res = await api.get('/support-users/all', {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.data.success) setUsers(res.data.supportUsers);
        } catch (e: any) {
            console.error('fetchUsers:', e?.response?.data || e.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => { fetchUsers(); }, []);
    const onRefresh = () => { setRefreshing(true); fetchUsers(); };

    const handleDelete = (userId: string, name: string) => {
        Alert.alert('Delete Member', `Remove ${name} from the support team?`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete', style: 'destructive',
                onPress: async () => {
                    try {
                        const token = await AsyncStorage.getItem('adminToken');
                        await api.delete(`/support-users/${userId}`, {
                            headers: { Authorization: `Bearer ${token}` },
                        });
                        setUsers(prev => prev.filter(u => u._id !== userId));
                    } catch (e: any) {
                        Alert.alert('Error', e?.response?.data?.message || 'Delete failed');
                    }
                },
            },
        ]);
    };

    const handleToggle = async (userId: string) => {
        setTogglingId(userId);
        try {
            const token = await AsyncStorage.getItem('adminToken');
            const res = await api.patch(`/support-users/${userId}/toggle-status`, {}, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.data.success) {
                setUsers(prev =>
                    prev.map(u => u._id === userId ? { ...u, isActive: res.data.user.isActive } : u)
                );
            }
        } catch (e: any) {
            Alert.alert('Error', e?.response?.data?.message || 'Toggle failed');
        } finally {
            setTogglingId(null);
        }
    };

    const handleSaveEdit = async (data: { username: string; email: string; password?: string }) => {
        if (!editingUser) return;
        try {
            const token = await AsyncStorage.getItem('adminToken');
            const res = await api.put(`/support-users/${editingUser._id}`, data, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.data.success) {
                setUsers(prev => prev.map(u => u._id === editingUser._id ? { ...u, ...res.data.user } : u));
                setEditingUser(null);
                Alert.alert('Success', 'Member updated successfully');
            }
        } catch (e: any) {
            Alert.alert('Error', e?.response?.data?.message || 'Update failed');
        }
    };

    const filtered = users.filter(u => {
        const matchesQuery = u.username.toLowerCase().includes(query.toLowerCase()) ||
            u.email.toLowerCase().includes(query.toLowerCase());
        const matchesFilter =
            filterStatus === 'all' ||
            (filterStatus === 'active' && u.isActive) ||
            (filterStatus === 'inactive' && !u.isActive);
        return matchesQuery && matchesFilter;
    });

    if (loading) return <LoadingScreen />;

    return (
        <View style={s.root}>
            {/* Header */}
            <View style={s.header}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={s.accentBar} />
                    <View>
                        <Text style={s.title}>Support Team</Text>
                        <Text style={s.subtitle}>
                            {filtered.length} member{filtered.length !== 1 ? 's' : ''}
                        </Text>
                    </View>
                </View>
                <TouchableOpacity style={s.addBtn} onPress={onAddMember} activeOpacity={0.85}>
                    <Ionicons name="person-add-outline" size={14} color="#fff" />
                    <Text style={s.addBtnTxt}>Add Member</Text>
                </TouchableOpacity>
            </View>

            {/* Search Box */}
            <View style={s.searchBox}>
                <Ionicons name="search-outline" size={16} color="#9ca3af" style={{ marginRight: 8 }} />
                <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search members…"
                    placeholderTextColor="#9ca3af"
                    style={s.searchInput}
                />
                {query.length > 0 && (
                    <TouchableOpacity onPress={() => setQuery('')}>
                        <Ionicons name="close-circle" size={16} color="#9ca3af" />
                    </TouchableOpacity>
                )}
            </View>

            {/* Filters */}
            <View style={s.filterRow}>
                {(['all', 'active', 'inactive'] as const).map(f => (
                    <TouchableOpacity
                        key={f}
                        onPress={() => setFilterStatus(f)}
                        style={[s.chip, filterStatus === f && s.chipActive]}
                        activeOpacity={0.8}
                    >
                        {f === 'active' && (
                            <View style={[s.chipDot, { backgroundColor: filterStatus === f ? '#fff' : '#10b981' }]} />
                        )}
                        {f === 'inactive' && (
                            <View style={[s.chipDot, { backgroundColor: filterStatus === f ? '#fff' : '#9ca3af' }]} />
                        )}
                        <Text style={[s.chipTxt, filterStatus === f && s.chipTxtActive]}>
                            {f.charAt(0).toUpperCase() + f.slice(1)}
                        </Text>
                    </TouchableOpacity>
                ))}
                <Text style={s.filterCount}>{filtered.length} shown</Text>
            </View>

            {/* Results List */}
            <ScrollView
                contentContainerStyle={s.list}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ACCENT} />}
            >
                {filtered.length === 0 ? (
                    <View style={s.empty}>
                        <Ionicons name="people-outline" size={52} color="#d1d5db" />
                        <Text style={s.emptyText}>No members found</Text>
                    </View>
                ) : (
                    filtered.map(user => (
                        <UserCard
                            key={user._id}
                            user={user}
                            toggling={togglingId === user._id}
                            onToggle={() => handleToggle(user._id)}
                            onDelete={() => handleDelete(user._id, user.username)}
                            onAssign={() => setAssigningUser(user)}
                            onEdit={() => setEditingUser(user)}
                        />
                    ))
                )}
                <View style={{ height: 24 }} />
            </ScrollView>

            <EditModal
                visible={!!editingUser}
                user={editingUser}
                onClose={() => setEditingUser(null)}
                onSave={handleSaveEdit}
            />

            <AssignModal
                visible={!!assigningUser}
                user={assigningUser}
                onClose={() => setAssigningUser(null)}
            />
        </View>
    );
}

// ─── Assign Modal Component ──────────────────────────────────────────────────
function AssignModal({ visible, user, onClose }: {
    visible: boolean;
    user: SupportUser | null;
    onClose: () => void;
}) {
    const [assigned, setAssigned] = useState<Project[]>([]);
    const [available, setAvailable] = useState<Project[]>([]);
    const [query, setQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [processingId, setProcessingId] = useState<string | null>(null);

    const fetchData = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        try {
            const token = await AsyncStorage.getItem('adminToken');
            const res = await api.get(`/project-assignments/support-user/${user._id}/assignment-data`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data.success) {
                setAssigned(res.data.assigned);
                setAvailable(res.data.available);
            }
        } catch (e) {
            console.error('fetchAssignmentData:', e);
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        if (visible) fetchData();
        else {
            setAssigned([]);
            setAvailable([]);
            setQuery('');
        }
    }, [visible, fetchData]);

    const handleAssign = async (projectId: string) => {
        if (!user) return;
        setProcessingId(projectId);
        try {
            const token = await AsyncStorage.getItem('adminToken');
            const res = await api.post('/project-assignments/assign', {
                projectId,
                supportUserId: user._id
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data.success) {
                fetchData();
            }
        } catch (e: any) {
            Alert.alert('Error', e?.response?.data?.message || 'Assignment failed');
        } finally {
            setProcessingId(null);
        }
    };

    const handleRemove = async (assignmentId: string, projectName: string) => {
        Alert.alert('Remove Access', `Are you sure you want to remove ${user?.username}'s access to ${projectName}?`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Remove', style: 'destructive',
                onPress: async () => {
                    setProcessingId(assignmentId);
                    try {
                        const token = await AsyncStorage.getItem('adminToken');
                        const res = await api.delete(`/project-assignments/${assignmentId}`, {
                            headers: { Authorization: `Bearer ${token}` }
                        });
                        if (res.data.success) {
                            fetchData();
                        }
                    } catch (e: any) {
                        Alert.alert('Error', e?.response?.data?.message || 'Removal failed');
                    } finally {
                        setProcessingId(null);
                    }
                }
            }
        ]);
    };

    const filteredAvailable = available.filter(p =>
        p.projectName.toLowerCase().includes(query.toLowerCase()) ||
        p.websiteUrl.toLowerCase().includes(query.toLowerCase())
    );

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={am.overlay}>
                <View style={am.content}>
                    <View style={am.header}>
                        <View>
                            <Text style={am.title}>Assign Products</Text>
                            <Text style={am.subtitle}>Member: {user?.username}</Text>
                        </View>
                        <TouchableOpacity onPress={onClose} style={am.closeBtn}>
                            <Ionicons name="close" size={24} color="#64748b" />
                        </TouchableOpacity>
                    </View>

                    {loading ? (
                        <View style={am.loader}>
                            <ActivityIndicator size="large" color={DARK_BLUE} />
                        </View>
                    ) : (
                        <ScrollView showsVerticalScrollIndicator={false} style={am.scroll}>
                            {/* Assigned Section */}
                            <Text style={am.sectionTitle}>Currently Assigned ({assigned.length})</Text>
                            {assigned.length === 0 ? (
                                <View style={am.emptySection}>
                                    <Text style={am.emptyText}>No products assigned yet</Text>
                                </View>
                            ) : (
                                assigned.map(p => (
                                    <ProjectItem
                                        key={p._id}
                                        project={p}
                                        onAction={() => handleRemove(p.assignmentId!, p.projectName)}
                                        actionType="remove"
                                        loading={processingId === p.assignmentId}
                                    />
                                ))
                            )}

                            {/* Available Section */}
                            <Text style={[am.sectionTitle, { marginTop: 24 }]}>Available to Assign</Text>
                            <View style={am.searchBar}>
                                <Ionicons name="search" size={16} color="#94a3b8" />
                                <TextInput
                                    placeholder="Search products..."
                                    style={am.searchInput}
                                    value={query}
                                    onChangeText={setQuery}
                                />
                            </View>

                            {filteredAvailable.length === 0 ? (
                                <View style={am.emptySection}>
                                    <Text style={am.emptyText}>No products available</Text>
                                </View>
                            ) : (
                                filteredAvailable.map(p => (
                                    <ProjectItem
                                        key={p._id}
                                        project={p}
                                        onAction={() => handleAssign(p._id)}
                                        actionType="assign"
                                        loading={processingId === p._id}
                                    />
                                ))
                            )}
                            <View style={{ height: 40 }} />
                        </ScrollView>
                    )}
                </View>
            </View>
        </Modal>
    );
}

function ProjectItem({ project, onAction, actionType, loading }: {
    project: Project;
    onAction: () => void;
    actionType: 'assign' | 'remove';
    loading: boolean;
}) {
    return (
        <View style={am.pItem}>
            {project.logoUrl ? (
                <Image source={{ uri: project.logoUrl }} style={am.pLogo} />
            ) : (
                <View style={am.pLogoPlaceholder}>
                    <Text style={am.pLogoTxt}>{project.projectName[0].toUpperCase()}</Text>
                </View>
            )}
            <View style={am.pInfo}>
                <Text style={am.pName} numberOfLines={1}>{project.projectName}</Text>
                <Text style={am.pUrl} numberOfLines={1}>{project.websiteUrl}</Text>
            </View>
            <TouchableOpacity
                style={[am.actionBtn, actionType === 'remove' ? am.removeBtn : am.assignBtn]}
                onPress={onAction}
                disabled={loading}
            >
                {loading ? (
                    <ActivityIndicator size="small" color={actionType === 'remove' ? '#ef4444' : DARK_BLUE} />
                ) : (
                    <Ionicons
                        name={actionType === 'remove' ? "trash-outline" : "add-circle-outline"}
                        size={20}
                        color={actionType === 'remove' ? '#ef4444' : DARK_BLUE}
                    />
                )}
            </TouchableOpacity>
        </View>
    );
}

const am = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
    content: { backgroundColor: '#fff', borderTopLeftRadius: 32, borderTopRightRadius: 32, height: '85%', padding: 24 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
    title: { fontSize: 22, fontFamily: 'Geom-ExtraBold', color: DARK_BLUE },
    subtitle: { fontSize: 13, fontFamily: 'Geom-Medium', color: '#64748b', marginTop: 2 },
    closeBtn: { padding: 4 },
    loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    scroll: { flex: 1 },
    sectionTitle: { fontSize: 15, fontFamily: 'Geom-Bold', color: '#1e293b', marginBottom: 12 },
    emptySection: { padding: 20, backgroundColor: '#f8fafc', borderRadius: 16, alignItems: 'center', borderStyle: 'dashed', borderWidth: 1, borderColor: '#cbd5e1' },
    emptyText: { color: '#94a3b8', fontSize: 13, fontFamily: 'Geom-Medium' },
    searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f1f5f9', borderRadius: 12, paddingHorizontal: 12, marginBottom: 16 },
    searchInput: { flex: 1, paddingVertical: 10, paddingHorizontal: 8, fontSize: 14, fontFamily: 'Geom-Medium', color: '#1e293b' },
    pItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#f1f5f9' },
    pLogo: { width: 40, height: 40, borderRadius: 10 },
    pLogoPlaceholder: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#e2e8f0', justifyContent: 'center', alignItems: 'center' },
    pLogoTxt: { fontSize: 18, fontFamily: 'Geom-Bold', color: '#64748b' },
    pInfo: { flex: 1, marginLeft: 12 },
    pName: { fontSize: 14, fontFamily: 'Geom-Bold', color: '#1e293b' },
    pUrl: { fontSize: 12, fontFamily: 'Geom-Medium', color: '#94a3b8', marginTop: 2 },
    actionBtn: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
    assignBtn: { backgroundColor: '#eff6ff' },
    removeBtn: { backgroundColor: '#fef2f2' },
});

// ─── Edit Modal Component ───────────────────────────────────────────────────
function EditModal({ visible, user, onClose, onSave }: {
    visible: boolean;
    user: SupportUser | null;
    onClose: () => void;
    onSave: (data: { username: string; email: string; password?: string }) => Promise<void>;
}) {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (user) {
            setUsername(user.username);
            setEmail(user.email);
            setPassword('');
        }
    }, [user]);

    const handleSave = async () => {
        if (!username || !email) {
            Alert.alert('Error', 'Name and Email are required');
            return;
        }
        setSaving(true);
        await onSave({ username, email, password: password || undefined });
        setSaving(false);
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={m.overlay}>
                <View style={m.content}>
                    <Text style={m.title}>Edit Member</Text>

                    <View style={m.inputGroup}>
                        <Text style={m.label}>Username</Text>
                        <TextInput value={username} onChangeText={setUsername} placeholder="Username" style={m.input} />
                    </View>

                    <View style={m.inputGroup}>
                        <Text style={m.label}>Email Address</Text>
                        <TextInput value={email} onChangeText={setEmail} placeholder="Email" keyboardType="email-address" style={m.input} />
                    </View>

                    <View style={m.inputGroup}>
                        <Text style={m.label}>New Password (Optional)</Text>
                        <TextInput value={password} onChangeText={setPassword} placeholder="Leave blank to keep current" secureTextEntry style={m.input} />
                    </View>

                    <View style={m.footer}>
                        <TouchableOpacity style={m.cancelBtn} onPress={onClose} disabled={saving}>
                            <Text style={m.cancelBtnTxt}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={m.saveBtn} onPress={handleSave} disabled={saving}>
                            {saving ? <ActivityIndicator size="small" color="#fff" /> : <Text style={m.saveBtnTxt}>Save Changes</Text>}
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const m = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
    content: { backgroundColor: '#fff', borderRadius: 24, padding: 24, elevation: 5 },
    title: { fontSize: 20, fontFamily: 'Geom-ExtraBold', color: DARK_BLUE, marginBottom: 20 },
    inputGroup: { marginBottom: 16 },
    label: { fontSize: 13, fontFamily: 'Geom-Bold', color: '#64748b', marginBottom: 6 },
    input: {
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        fontSize: 14,
        fontFamily: 'Geom-Regular',
        color: '#1e293b',
    },
    footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 10 },
    cancelBtn: { paddingVertical: 12, paddingHorizontal: 20 },
    cancelBtnTxt: { fontSize: 14, fontFamily: 'Geom-Bold', color: '#64748b' },
    saveBtn: { backgroundColor: DARK_BLUE, paddingVertical: 12, paddingHorizontal: 24, borderRadius: 12, minWidth: 120, alignItems: 'center' },
    saveBtnTxt: { fontSize: 14, fontFamily: 'Geom-Bold', color: '#fff' },
});

// ─── User Card Component ────────────────────────────────────────────────────
function UserCard({ user, toggling, onToggle, onDelete, onAssign, onEdit }: {
    user: SupportUser;
    toggling: boolean;
    onToggle: () => void;
    onDelete: () => void;
    onAssign: () => void;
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

    const maxHeight = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 120] });
    const arrowSpin = rotate.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
    const bg = avatarColor(user.username);

    return (
        <View style={c.card}>
            <View style={c.row}>
                <View style={[c.avatar, { backgroundColor: bg }]}>
                    <Text style={c.avatarTxt}>{user.username[0].toUpperCase()}</Text>
                </View>
                <View style={c.info}>
                    <Text style={c.name} numberOfLines={1}>{user.username}</Text>
                    <Text style={c.email} numberOfLines={1}>{user.email}</Text>
                    <View style={c.metaRow}>
                        <View style={[c.badge, user.isActive ? c.badgeOn : c.badgeOff]}>
                            <View style={[c.dot, { backgroundColor: user.isActive ? '#10b981' : '#9ca3af' }]} />
                            <Text style={[c.badgeTxt, { color: user.isActive ? '#059669' : '#6b7280' }]}>
                                {user.isActive ? 'Active' : 'Inactive'}
                            </Text>
                        </View>
                        <Text style={c.date}>{fmtDate(user.createdAt)}</Text>
                    </View>
                </View>
                <TouchableOpacity onPress={toggle} style={c.arrowBtn} activeOpacity={0.7}>
                    <Animated.View style={{ transform: [{ rotate: arrowSpin }] }}>
                        <Ionicons name="chevron-up" size={20} color={DARK_BLUE} />
                    </Animated.View>
                </TouchableOpacity>
            </View>

            <Animated.View style={[c.actionsWrap, { maxHeight, overflow: 'hidden' }]}>
                <View style={c.divider} />
                <View style={c.actionsRow}>
                    <TouchableOpacity style={c.actionBtn} onPress={onAssign} activeOpacity={0.8}>
                        <View style={[c.actionIcon, { backgroundColor: '#e0e7ff' }]}>
                            <Ionicons name="git-branch-outline" size={15} color={DARK_BLUE} />
                        </View>
                        <Text style={[c.actionTxt, { color: DARK_BLUE }]}>Assign</Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={c.actionBtn} onPress={onToggle} activeOpacity={0.8} disabled={toggling}>
                        <View style={[c.actionIcon, { backgroundColor: user.isActive ? '#fef3c7' : '#d1fae5' }]}>
                            {toggling ? <ActivityIndicator size="small" color={DARK_BLUE} /> : (
                                <Ionicons name={user.isActive ? 'pause-circle-outline' : 'play-circle-outline'} size={15} color={user.isActive ? '#f59e0b' : '#10b981'} />
                            )}
                        </View>
                        <Text style={[c.actionTxt, { color: user.isActive ? '#f59e0b' : '#10b981' }]}>
                            {user.isActive ? 'Deactivate' : 'Activate'}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={c.actionBtn} onPress={onEdit} activeOpacity={0.8}>
                        <View style={[c.actionIcon, { backgroundColor: '#e0f2fe' }]}>
                            <Ionicons name="create-outline" size={15} color="#0284c7" />
                        </View>
                        <Text style={[c.actionTxt, { color: '#0284c7' }]}>Edit</Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={c.actionBtn} onPress={onDelete} activeOpacity={0.8}>
                        <View style={[c.actionIcon, { backgroundColor: '#fee2e2' }]}>
                            <Ionicons name="trash-outline" size={15} color="#ef4444" />
                        </View>
                        <Text style={[c.actionTxt, { color: '#ef4444' }]}>Delete</Text>
                    </TouchableOpacity>
                </View>
            </Animated.View>
        </View>
    );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#f4f6fa' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 20, paddingBottom: 14 },
    accentBar: { width: 4, height: 24, borderRadius: 2, backgroundColor: ACCENT },
    title: { fontSize: 20, fontFamily: 'Geom-ExtraBold', color: DARK_BLUE },
    subtitle: { fontSize: 12, color: '#9ca3af', marginTop: 1, fontFamily: 'Geom-Regular' },
    addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: DARK_BLUE, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 22 },
    addBtnTxt: { color: '#fff', fontSize: 12, fontFamily: 'Geom-Bold' },
    searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e5e7eb', paddingHorizontal: 14, paddingVertical: 10, marginHorizontal: 16, marginBottom: 10 },
    searchInput: { flex: 1, fontSize: 13, color: '#111827', padding: 0, fontFamily: 'Geom-Regular' },
    filterRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginBottom: 14, gap: 8 },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e7eb' },
    chipActive: { backgroundColor: DARK_BLUE, borderColor: DARK_BLUE },
    chipDot: { width: 6, height: 6, borderRadius: 3 },
    chipTxt: { fontSize: 12, fontFamily: 'Geom-SemiBold', color: '#374151' },
    chipTxtActive: { color: '#fff' },
    filterCount: { marginLeft: 'auto', fontSize: 11, color: '#9ca3af', fontFamily: 'Geom-Regular' },
    list: { paddingHorizontal: 16, gap: 12 },
    empty: { alignItems: 'center', paddingVertical: 60 },
    emptyText: { color: '#9ca3af', fontSize: 14, marginTop: 10, fontFamily: 'Geom-Regular' },
});

const c = StyleSheet.create({
    card: { backgroundColor: '#fff', borderRadius: 18, elevation: 3, overflow: 'hidden' },
    row: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    avatar: { width: 46, height: 46, borderRadius: 23, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    avatarTxt: { color: '#fff', fontFamily: 'Geom-ExtraBold', fontSize: 18 },
    info: { flex: 1 },
    name: { fontSize: 14, fontFamily: 'Geom-Bold', color: '#111827' },
    email: { fontSize: 11, color: '#9ca3af', marginTop: 1, fontFamily: 'Geom-Regular' },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
    badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
    badgeOn: { backgroundColor: '#d1fae5' },
    badgeOff: { backgroundColor: '#f3f4f6' },
    dot: { width: 6, height: 6, borderRadius: 3 },
    badgeTxt: { fontSize: 10, fontFamily: 'Geom-Bold' },
    date: { fontSize: 10, color: '#9ca3af', fontFamily: 'Geom-Regular' },
    arrowBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#f0f4ff', justifyContent: 'center', alignItems: 'center', marginLeft: 8 },
    actionsWrap: { paddingHorizontal: 14, paddingBottom: 0 },
    divider: { height: 1, backgroundColor: '#f3f4f6', marginBottom: 10 },
    actionsRow: { flexDirection: 'row', justifyContent: 'space-around', paddingBottom: 14 },
    actionBtn: { alignItems: 'center', gap: 5 },
    actionIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    actionTxt: { fontSize: 10, fontFamily: 'Geom-SemiBold' },
});
