import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    StyleSheet,
    Image,
    Modal,
    Dimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import api from '../../service/api';
import LoadingScreen from '../../components/LoadingScreen';

const { width } = Dimensions.get('window');

// ─── Types ────────────────────────────────────────────────────────────────────
interface ProductStat {
    projectId: string;
    projectName: string;
    logoUrl?: string;   // injected from projects API
    total: number;
    resolved: number;
    pending: number;
    unresolved: number;
    unassigned: number;
    needsAssist: number;
}

interface Overall {
    total: number;
    resolved: number;
    pending: number;
    unresolved: number;
    unassigned: number;
    needsAssist: number;
}

interface DashboardData {
    overall: Overall;
    products: ProductStat[];
}

type FilterKey = 'today' | 'yesterday' | 'date' | 'range';

const FILTERS: { key: FilterKey; label: string; icon?: string }[] = [
    { key: 'today', label: 'Today' },
    { key: 'yesterday', label: 'Yesterday' },
    { key: 'date', label: 'Specific Date', icon: 'calendar-outline' },
    { key: 'range', label: 'Date Range', icon: 'calendar-number-outline' },
];

const fmtDate = (date: Date) => {
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const toISODate = (date: Date) => {
    return date.toISOString().split('T')[0];
};

// ─── Main Component ───────────────────────────────────────────────────────────
export default function AdminHome() {
    const [data, setData] = useState<DashboardData | null>(null);
    const [supportCount, setSupportCount] = useState<number>(0);
    const [productCount, setProductCount] = useState<number>(0);
    const [filter, setFilter] = useState<FilterKey>('today');

    // Explicit date tracking
    const [selectedDate, setSelectedDate] = useState<Date>(new Date());
    const [startDate, setStartDate] = useState<Date>(new Date());
    const [endDate, setEndDate] = useState<Date>(new Date());

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showDatePicker, setShowDatePicker] = useState(false);

    const fetchAll = useCallback(async (
        activeFilter: FilterKey = filter,
        sDate: Date = selectedDate,
        stDate: Date = startDate,
        enDate: Date = endDate
    ) => {
        try {
            setError(null);
            const token = await AsyncStorage.getItem('adminToken');
            if (!token) return;
            const headers = { Authorization: `Bearer ${token}` };

            let url = `/dashboard/stats?filter=${activeFilter}`;
            if (activeFilter === 'date') {
                url += `&date=${toISODate(sDate)}`;
            } else if (activeFilter === 'range') {
                url += `&from=${toISODate(stDate)}&to=${toISODate(enDate)}`;
            }

            // ── Phase 1: fast — stats + support count (no S3 logo calls) ─────
            const [statsRes, supportRes] = await Promise.all([
                api.get(url, { headers }),
                api.get('/support-users/count', { headers }),
            ]);

            if (statsRes.data.success) {
                setData({
                    overall: statsRes.data.overall,
                    products: statsRes.data.products ?? [],
                });
                setProductCount((statsRes.data.products ?? []).length);
            }
            setSupportCount(supportRes.data.count ?? 0);

            setLoading(false);
            setRefreshing(false);

            // ── Phase 2: background — project logos ──────
            api.get('/projects/all', { headers })
                .then(projectsRes => {
                    const projectsList = projectsRes.data.projects ?? [];
                    const logoMap: Record<string, string> = {};
                    projectsList.forEach((p: any) => {
                        if (p.projectId && p.widgetConfig?.logoUrl) {
                            logoMap[p.projectId] = p.widgetConfig.logoUrl;
                        }
                    });
                    setData(prev => prev ? {
                        ...prev,
                        products: prev.products.map(p => ({
                            ...p,
                            logoUrl: logoMap[p.projectId] ?? p.logoUrl,
                        })),
                    } : prev);
                })
                .catch(() => { });

        } catch (err: any) {
            console.error('AdminHome fetch error:', err?.response?.data || err.message);
            setError('Failed to load data. Please refresh.');
            setLoading(false);
            setRefreshing(false);
        }
    }, [filter, selectedDate, startDate, endDate]);

    useEffect(() => {
        if (filter === 'today' || filter === 'yesterday') {
            fetchAll(filter);
        }
    }, [filter]);

    const onRefresh = () => { setRefreshing(true); fetchAll(filter); };

    const onFilterChange = (f: FilterKey) => {
        if (f === 'date' || f === 'range') {
            setShowDatePicker(true);
            setFilter(f);
            return;
        }
        setFilter(f);
        setLoading(true);
    };

    const handleDateSelected = (sDate: Date, stDate?: Date, enDate?: Date) => {
        setShowDatePicker(false);
        setLoading(true);
        if (filter === 'date') {
            setSelectedDate(sDate);
            fetchAll('date', sDate);
        } else {
            if (stDate && enDate) {
                setStartDate(stDate);
                setEndDate(enDate);
                fetchAll('range', sDate, stDate, enDate);
            }
        }
    };

    const filterDisplayLabel = useMemo(() => {
        if (filter === 'today') return 'Today';
        if (filter === 'yesterday') return 'Yesterday';
        if (filter === 'date') return fmtDate(selectedDate);
        if (filter === 'range') return `${fmtDate(startDate)} - ${fmtDate(endDate)}`;
        return 'Today';
    }, [filter, selectedDate, startDate, endDate]);

    // ── Render helpers ────────────────────────────────────────────────────────
    const StatCard = ({
        label, value, highlight = false,
    }: { label: string; value: number; highlight?: boolean }) => (
        <View style={[styles.statCard, highlight && styles.statCardHighlight]}>
            <Text style={[styles.statValue, highlight && styles.statValueHighlight]}>
                {value}
            </Text>
            <Text style={[styles.statLabel, highlight && styles.statLabelHighlight]}>
                {label}
            </Text>
        </View>
    );

    const ProductCard = ({ p }: { p: ProductStat }) => (
        <View style={styles.productCard}>
            <View style={styles.productHeader}>
                <View style={styles.productIconBox}>
                    {p.logoUrl ? (
                        <Image source={{ uri: p.logoUrl }} style={styles.productLogo} resizeMode="contain" />
                    ) : (
                        <Ionicons name="cube-outline" size={18} color="#6366f1" />
                    )}
                </View>
                <Text style={styles.productName} numberOfLines={1}>{p.projectName}</Text>
            </View>
            <Text style={styles.productTotal}>{p.total}</Text>
            <Text style={styles.productTotalLabel}>TOTAL CHATS</Text>
            <View style={styles.productStatsRow}>
                {[
                    { label: 'RESOLVED', value: p.resolved, color: '#6366f1' },
                    { label: 'PENDING', value: p.pending, color: '#111827' },
                    { label: 'UNRESOLVED', value: p.unresolved, color: '#111827' },
                ].map(s => (
                    <View key={s.label} style={styles.productStat}>
                        <Text style={[styles.productStatValue, { color: s.color }]}>{s.value}</Text>
                        <Text style={styles.productStatLabel}>{s.label}</Text>
                    </View>
                ))}
            </View>
        </View>
    );

    if (loading && !refreshing) return <LoadingScreen />;

    return (
        <View style={styles.root}>
            <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6366f1" />}
            >
                {/* ── Header ──────────────────────────────────────────────────── */}
                <View style={styles.headerRow}>
                    <View style={[styles.accentBar]} />
                    <Text style={styles.title}>Chat Analytics</Text>
                    <View style={styles.headerRight}>
                        <Text style={styles.showingLabel}>Showing: </Text>
                        <Text style={styles.showingValue}>{filterDisplayLabel}</Text>
                    </View>
                </View>

                {/* ── Filter bar ──────────────────────────────────────────────── */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterBar}>
                    <View style={styles.filterRow}>
                        {FILTERS.map(f => (
                            <TouchableOpacity
                                key={f.key}
                                onPress={() => onFilterChange(f.key)}
                                style={[styles.filterBtn, filter === f.key && styles.filterBtnActive]}
                                activeOpacity={0.8}
                            >
                                {f.icon && <Ionicons name={f.icon as any} size={14} color={filter === f.key ? '#fff' : '#64748b'} />}
                                <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>
                                    {f.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </ScrollView>

                {error && (
                    <View style={styles.errorBox}>
                        <Ionicons name="alert-circle-outline" size={16} color="#dc2626" />
                        <Text style={styles.errorText}>{error}</Text>
                    </View>
                )}

                {/* ── Overall Summary ─────────────────────────────────────────── */}
                <Text style={styles.sectionTitle}>Overall Summary</Text>
                <View style={styles.summaryGrid}>
                    <StatCard label="TOTAL PRODUCTS" value={productCount} />
                    <StatCard label="SUPPORT USERS" value={supportCount} />
                    <StatCard label="TOTAL CHATS" value={data?.overall.total ?? 0} />
                    <StatCard label="RESOLVED" value={data?.overall.resolved ?? 0} highlight />
                    <StatCard label="PENDING" value={data?.overall.pending ?? 0} />
                    <StatCard label="UNRESOLVED" value={data?.overall.unresolved ?? 0} />
                </View>

                {/* ── Deployment Performance ──────────────────────────────────── */}
                <View style={styles.deployHeader}>
                    <View>
                        <Text style={styles.sectionTitle}>Deployment Performance</Text>
                        <Text style={styles.sectionSubtitle}>Granular metrics per product engine</Text>
                    </View>
                </View>

                {(!data?.products || data.products.length === 0) ? (
                    <View style={styles.emptyBox}>
                        <Ionicons name="cube-outline" size={40} color="#d1d5db" />
                        <Text style={styles.emptyText}>No products found for this period</Text>
                    </View>
                ) : (
                    <View style={styles.productsGrid}>
                        {data.products.map(p => (
                            <ProductCard key={p.projectId} p={p} />
                        ))}
                    </View>
                )}

                <View style={{ height: 40 }} />
            </ScrollView>

            <DatePickerModal
                visible={showDatePicker}
                mode={filter}
                onClose={() => setShowDatePicker(false)}
                onConfirm={handleDateSelected}
                initialDate={selectedDate}
                initialStart={startDate}
                initialEnd={endDate}
            />
        </View>
    );
}

// ─── Date Picker Modal ────────────────────────────────────────────────────────
function DatePickerModal({ visible, mode, onClose, onConfirm, initialDate, initialStart, initialEnd }: any) {
    // Basic calendar state
    const [viewDate, setViewDate] = useState(new Date());
    const [selected, setSelected] = useState<Date | null>(mode === 'date' ? initialDate : null);
    const [rangeStart, setRangeStart] = useState<Date | null>(mode === 'range' ? initialStart : null);
    const [rangeEnd, setRangeEnd] = useState<Date | null>(mode === 'range' ? initialEnd : null);

    useEffect(() => {
        if (visible) {
            setViewDate(new Date());
            if (mode === 'date') setSelected(initialDate);
            else {
                setRangeStart(initialStart);
                setRangeEnd(initialEnd);
            }
        }
    }, [visible, mode]);

    const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
    const firstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();

    const generateDays = () => {
        const year = viewDate.getFullYear();
        const month = viewDate.getMonth();
        const daysCount = daysInMonth(year, month);
        const startOffset = firstDayOfMonth(year, month);
        const days = [];

        // Padding
        for (let i = 0; i < startOffset; i++) days.push(null);
        // Days
        for (let i = 1; i <= daysCount; i++) days.push(new Date(year, month, i));

        return days;
    };

    const handleDayPress = (day: Date) => {
        if (mode === 'date') {
            setSelected(day);
        } else {
            if (!rangeStart || (rangeStart && rangeEnd)) {
                setRangeStart(day);
                setRangeEnd(null);
            } else if (day < rangeStart) {
                setRangeStart(day);
            } else {
                setRangeEnd(day);
            }
        }
    };

    const isSelected = (day: Date) => {
        if (!day) return false;
        if (mode === 'date') return selected?.toDateString() === day.toDateString();
        return rangeStart?.toDateString() === day.toDateString() || rangeEnd?.toDateString() === day.toDateString();
    };

    const isInRange = (day: Date) => {
        if (!day || mode !== 'range' || !rangeStart || !rangeEnd) return false;
        return day > rangeStart && day < rangeEnd;
    };

    const changeMonth = (offset: number) => {
        const newDate = new Date(viewDate);
        newDate.setMonth(viewDate.getMonth() + offset);
        setViewDate(newDate);
    };

    const handleConfirm = () => {
        if (mode === 'date' && selected) {
            onConfirm(selected);
        } else if (mode === 'range' && rangeStart && rangeEnd) {
            onConfirm(null, rangeStart, rangeEnd);
        }
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={ds.overlay}>
                <View style={ds.content}>
                    <View style={ds.header}>
                        <Text style={ds.title}>{mode === 'date' ? 'Select Date' : 'Select Range'}</Text>
                        <TouchableOpacity onPress={onClose}><Ionicons name="close" size={24} color="#64748b" /></TouchableOpacity>
                    </View>

                    {/* Month Nav */}
                    <View style={ds.monthNav}>
                        <TouchableOpacity onPress={() => changeMonth(-1)} style={ds.navBtn}><Ionicons name="chevron-back" size={20} color="#1e293b" /></TouchableOpacity>
                        <Text style={ds.monthText}>{viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</Text>
                        <TouchableOpacity onPress={() => changeMonth(1)} style={ds.navBtn}><Ionicons name="chevron-forward" size={20} color="#1e293b" /></TouchableOpacity>
                    </View>

                    {/* Calendar Grid */}
                    <View style={ds.grid}>
                        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, ix) => <Text key={`${d}-${ix}`} style={ds.weekday}>{d}</Text>)}
                        {generateDays().map((day, ix) => (
                            <TouchableOpacity
                                key={ix}
                                disabled={!day}
                                onPress={() => day && handleDayPress(day)}
                                style={[
                                    ds.day,
                                    day && isSelected(day) && ds.daySelected,
                                    day && isInRange(day) && ds.dayInRange
                                ]}
                            >
                                <Text style={[
                                    ds.dayTxt,
                                    !day && { opacity: 0 },
                                    day && isSelected(day) && ds.dayTxtSelected,
                                    day && isInRange(day) && ds.dayTxtInRange
                                ]}>
                                    {day?.getDate()}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <TouchableOpacity
                        style={[ds.confirmBtn, (mode === 'date' ? !selected : (!rangeStart || !rangeEnd)) && ds.confirmBtnDisabled]}
                        onPress={handleConfirm}
                        disabled={mode === 'date' ? !selected : (!rangeStart || !rangeEnd)}
                    >
                        <Text style={ds.confirmBtnTxt}>Apply Filter</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
}

const ds = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    content: { backgroundColor: '#fff', borderRadius: 24, padding: 20, width: '100%', maxWidth: 360 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
    title: { fontSize: 18, fontFamily: 'Geom-Bold', color: '#1e293b' },
    monthNav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    monthText: { fontSize: 15, fontFamily: 'Geom-Bold', color: '#1e293b' },
    navBtn: { padding: 8, backgroundColor: '#f1f5f9', borderRadius: 10 },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    weekday: { width: '14.28%', textAlign: 'center', fontSize: 12, fontFamily: 'Geom-Bold', color: '#94a3b8', marginBottom: 10 },
    day: { width: '14.28%', height: 40, justifyContent: 'center', alignItems: 'center', marginBottom: 4, borderRadius: 10 },
    daySelected: { backgroundColor: '#6366f1' },
    dayInRange: { backgroundColor: '#eef2ff', borderRadius: 0 },
    dayTxt: { fontSize: 14, fontFamily: 'Geom-Medium', color: '#1e293b' },
    dayTxtSelected: { color: '#fff', fontFamily: 'Geom-Bold' },
    dayTxtInRange: { color: '#6366f1' },
    confirmBtn: { backgroundColor: '#6366f1', padding: 15, borderRadius: 14, marginTop: 20, alignItems: 'center' },
    confirmBtnDisabled: { backgroundColor: '#cbd5e1' },
    confirmBtnTxt: { color: '#fff', fontSize: 15, fontFamily: 'Geom-Bold' },
});

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#f4f6fa' },
    content: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 8 },

    headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    accentBar: { width: 4, height: 22, borderRadius: 2, backgroundColor: '#6366f1', marginRight: 10 },
    title: { fontSize: 20, fontFamily: 'Geom-Bold', color: '#111827', flex: 1 },
    headerRight: { alignItems: 'flex-end' },
    showingLabel: { fontSize: 10, color: '#9ca3af', fontFamily: 'Geom-Regular' },
    showingValue: { fontSize: 11, color: '#374151', fontFamily: 'Geom-SemiBold' },

    filterBar: { marginBottom: 20 },
    filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    filterBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingHorizontal: 14, paddingVertical: 8,
        borderRadius: 20, backgroundColor: '#fff',
        borderWidth: 1, borderColor: '#e5e7eb',
    },
    filterBtnActive: { backgroundColor: '#6366f1', borderColor: '#6366f1' },
    filterText: { fontSize: 12, color: '#64748b', fontFamily: 'Geom-Medium' },
    filterTextActive: { color: '#fff', fontFamily: 'Geom-Bold' },

    errorBox: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        backgroundColor: '#fef2f2', borderRadius: 10,
        padding: 12, marginBottom: 16,
        borderWidth: 1, borderColor: '#fecaca',
    },
    errorText: { color: '#dc2626', fontSize: 13, flex: 1, fontFamily: 'Geom-Regular' },

    sectionTitle: { fontSize: 15, fontFamily: 'Geom-Bold', color: '#111827', marginBottom: 4 },
    sectionSubtitle: { fontSize: 11, color: '#6366f1', marginBottom: 12, fontFamily: 'Geom-Regular' },

    summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 24 },
    statCard: {
        backgroundColor: '#fff',
        borderRadius: 14,
        paddingVertical: 14, paddingHorizontal: 12,
        minWidth: '30%', flex: 1,
        elevation: 2,
    },
    statCardHighlight: { borderWidth: 1.5, borderColor: '#6366f1' },
    statValue: { fontSize: 22, fontFamily: 'Geom-ExtraBold', color: '#111827', marginBottom: 4 },
    statValueHighlight: { color: '#6366f1' },
    statLabel: { fontSize: 8.5, fontFamily: 'Geom-SemiBold', color: '#9ca3af', letterSpacing: 0.5 },
    statLabelHighlight: { color: '#6366f1' },

    deployHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 4 },
    productsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    productCard: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 14,
        width: (width - 44) / 2,
        elevation: 2,
    },
    productHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 },
    productIconBox: { width: 32, height: 32, borderRadius: 8, backgroundColor: '#ede9fe', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
    productLogo: { width: 28, height: 28, borderRadius: 6 },
    productName: { fontSize: 13, fontFamily: 'Geom-Bold', color: '#111827', flex: 1 },
    productTotal: { fontSize: 28, fontFamily: 'Geom-ExtraBold', color: '#111827', textAlign: 'center' },
    productTotalLabel: { fontSize: 9, color: '#9ca3af', textAlign: 'center', letterSpacing: 0.5, marginBottom: 12, fontFamily: 'Geom-Regular' },
    productStatsRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#f3f4f6', paddingTop: 10 },
    productStat: { alignItems: 'center', flex: 1 },
    productStatValue: { fontSize: 14, fontFamily: 'Geom-ExtraBold' },
    productStatLabel: { fontSize: 7, color: '#9ca3af', letterSpacing: 0.3, marginTop: 2, fontFamily: 'Geom-Regular' },

    emptyBox: { alignItems: 'center', paddingVertical: 40 },
    emptyText: { color: '#9ca3af', fontSize: 14, marginTop: 10, fontFamily: 'Geom-Regular' },
});
