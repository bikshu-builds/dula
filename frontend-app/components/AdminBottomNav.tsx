import React, { useEffect, useRef, useState } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    Animated,
    Dimensions,
    Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const { width } = Dimensions.get('window');

// ─── Tab config (4 tabs – FAB sits in the centre gap) ─────────────────────────
export const TABS = [
    { key: 'dashboard', label: 'Home', icon: 'grid-outline', activeIcon: 'grid' },
    { key: 'users', label: 'Users', icon: 'person-outline', activeIcon: 'person' },
    // ← FAB gap here →
    { key: 'products', label: 'Products', icon: 'cube-outline', activeIcon: 'cube' },
    { key: 'profile', label: 'Profile', icon: 'person-circle-outline', activeIcon: 'person-circle' },
] as const;

export type TabKey = typeof TABS[number]['key'];

// FAB action items
const FAB_ACTIONS = [
    { key: 'addMember', label: 'Add Member', icon: 'person-add-outline' },
    { key: 'addProduct', label: 'Add Product', icon: 'cube-outline' },
] as const;

export type FabActionKey = typeof FAB_ACTIONS[number]['key'];

// ─── Props ────────────────────────────────────────────────────────────────────
interface BottomNavProps {
    activeTab: TabKey;
    onTabPress: (key: TabKey) => void;
    onFabAction?: (key: FabActionKey) => void;
    bubbleColor?: string;
    accentColor?: string;
    unreadCounts?: Partial<Record<TabKey, number>>;
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function AdminBottomNav({
    activeTab,
    onTabPress,
    onFabAction,
    bubbleColor = '#0f2d5e',
    accentColor = '#6366f1',
    unreadCounts = {},
}: BottomNavProps) {
    // Each side has 2 tabs
    const SIDE_TABS = 2;
    const NAV_WIDTH = width - 40;
    // The pill has a centre hole for the FAB; each half holds 2 tabs
    const HALF_WIDTH = NAV_WIDTH / 2 - 34; // 34 = half of FAB slot
    const TAB_WIDTH = HALF_WIDTH / SIDE_TABS;
    const CIRCLE = 52;

    // Sliding active bubble (only for left/right tabs)
    const translateX = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(1)).current;

    // FAB open/close
    const [fabOpen, setFabOpen] = useState(false);
    const fabRotate = useRef(new Animated.Value(0)).current;
    const fabScale = useRef(new Animated.Value(1)).current;
    // Per-action animations
    const actionAnims = useRef(FAB_ACTIONS.map(() => new Animated.Value(0))).current;
    const actionScale = useRef(FAB_ACTIONS.map(() => new Animated.Value(0))).current;

    // ── Sliding bubble position ──────────────────────────────────────────────
    useEffect(() => {
        const idx = TABS.findIndex(t => t.key === activeTab);
        // Left side: indices 0,1  →  right side: indices 2,3
        const isRight = idx >= 2;
        let target: number;
        if (!isRight) {
            // left tabs: 0..HALF_WIDTH
            target = idx * TAB_WIDTH + TAB_WIDTH / 2 - CIRCLE / 2;
        } else {
            // right tabs start after the FAB gap (HALF_WIDTH + 68)
            const rightIdx = idx - 2;
            target = HALF_WIDTH + 68 + rightIdx * TAB_WIDTH + TAB_WIDTH / 2 - CIRCLE / 2;
        }

        Animated.parallel([
            Animated.spring(translateX, {
                toValue: target,
                useNativeDriver: true,
                tension: 70,
                friction: 9,
            }),
            Animated.sequence([
                Animated.timing(scaleAnim, { toValue: 0.82, duration: 70, useNativeDriver: true }),
                Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 130, friction: 7 }),
            ]),
        ]).start();
    }, [activeTab]);

    // ── FAB toggle ──────────────────────────────────────────────────────────
    const toggleFab = () => {
        const opening = !fabOpen;
        setFabOpen(opening);

        Animated.parallel([
            // Rotate "+" to "×"
            Animated.spring(fabRotate, {
                toValue: opening ? 1 : 0,
                useNativeDriver: true,
                tension: 120,
                friction: 8,
            }),
            // Bounce the FAB itself
            Animated.sequence([
                Animated.timing(fabScale, { toValue: 0.88, duration: 60, useNativeDriver: true }),
                Animated.spring(fabScale, { toValue: 1, useNativeDriver: true, tension: 160, friction: 7 }),
            ]),
            // Stagger action items
            ...FAB_ACTIONS.map((_, i) =>
                Animated.sequence([
                    Animated.delay(i * 55),
                    Animated.parallel([
                        Animated.spring(actionAnims[i], {
                            toValue: opening ? 1 : 0,
                            useNativeDriver: true,
                            tension: 100,
                            friction: 8,
                        }),
                        Animated.spring(actionScale[i], {
                            toValue: opening ? 1 : 0,
                            useNativeDriver: true,
                            tension: 120,
                            friction: 7,
                        }),
                    ]),
                ])
            ),
        ]).start();
    };

    const fabSpin = fabRotate.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] });

    // ── Helpers ─────────────────────────────────────────────────────────────
    const renderTab = (tab: typeof TABS[number], localIdx: number, isRight: boolean) => {
        const isActive = tab.key === activeTab;
        return (
            <TouchableOpacity
                key={tab.key}
                onPress={() => { if (fabOpen) toggleFab(); onTabPress(tab.key); }}
                activeOpacity={0.7}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 8, position: 'relative' }}
            >
                {!isActive && (
                    <View style={{ position: 'relative' }}>
                        <Ionicons name={tab.icon as any} size={20} color="#9ca3af" />
                        {unreadCounts[tab.key] ? (
                            <View style={{
                                position: 'absolute',
                                top: -4, right: -6,
                                backgroundColor: '#ef4444',
                                borderRadius: 8,
                                minWidth: 14, height: 14,
                                justifyContent: 'center', alignItems: 'center',
                                paddingHorizontal: 3,
                                borderWidth: 1, borderColor: '#fff'
                            }}>
                                <Text style={{ color: '#fff', fontSize: 7, fontFamily: 'Geom-Bold' }}>
                                    {unreadCounts[tab.key]}
                                </Text>
                            </View>
                        ) : null}
                    </View>
                )}
                {isActive && <View style={{ height: 20 }} />}
                <Text style={{
                    fontSize: 9, marginTop: 3,
                    color: isActive ? accentColor : '#9ca3af',
                    fontFamily: isActive ? 'Geom-Bold' : 'Geom-Medium',
                }}>
                    {tab.label}
                </Text>
            </TouchableOpacity>
        );
    };

    return (
        <View style={{ marginHorizontal: 20, marginBottom: 16 }}>

            {/* ── FAB action bubbles (rendered ABOVE the nav pill) ─────────── */}
            {FAB_ACTIONS.map((action, i) => {
                // Spread: left action to the left, right action to the right
                const direction = i === 0 ? -1 : 1;
                const translateXVal = actionAnims[i].interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, direction * 72],
                });
                const translateYVal = actionAnims[i].interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -90],
                });

                return (
                    <Animated.View
                        key={action.key}
                        pointerEvents={fabOpen ? 'auto' : 'none'}
                        style={{
                            position: 'absolute',
                            bottom: 62,
                            alignSelf: 'center',
                            alignItems: 'center',
                            opacity: actionAnims[i],
                            transform: [
                                { translateX: translateXVal },
                                { translateY: translateYVal },
                                { scale: actionScale[i] },
                            ],
                            zIndex: 30,
                        }}
                    >
                        <TouchableOpacity
                            onPress={() => { toggleFab(); onFabAction?.(action.key); }}
                            activeOpacity={0.85}
                            style={{
                                width: 52,
                                height: 52,
                                borderRadius: 26,
                                backgroundColor: '#111',
                                justifyContent: 'center',
                                alignItems: 'center',
                                shadowColor: '#000',
                                shadowOpacity: 0.35,
                                shadowRadius: 10,
                                shadowOffset: { width: 0, height: 4 },
                                elevation: 14,
                            }}
                        >
                            <Ionicons name={action.icon as any} size={22} color="#fff" />
                        </TouchableOpacity>
                        <Text style={{
                            marginTop: 5, fontSize: 10, color: '#111',
                            fontFamily: 'Geom-SemiBold', textAlign: 'center',
                        }}>
                            {action.label}
                        </Text>
                    </Animated.View>
                );
            })}

            {/* ── Nav pill ─────────────────────────────────────────────────── */}
            <View style={{
                backgroundColor: '#ffffff',
                borderRadius: 40,
                height: 66,
                flexDirection: 'row',
                alignItems: 'center',
                shadowColor: accentColor,
                shadowOpacity: 0.18,
                shadowRadius: 20,
                shadowOffset: { width: 0, height: 6 },
                elevation: 12,
                overflow: 'visible',
                position: 'relative',
                paddingHorizontal: 4,
            }}>

                {/* Sliding active bubble */}
                <Animated.View style={{
                    position: 'absolute',
                    top: -16,
                    left: 0,
                    width: CIRCLE,
                    height: CIRCLE,
                    borderRadius: CIRCLE / 2,
                    backgroundColor: bubbleColor,
                    transform: [{ translateX }, { scale: scaleAnim }],
                    shadowColor: accentColor,
                    shadowOpacity: 0.55,
                    shadowRadius: 14,
                    shadowOffset: { width: 0, height: 5 },
                    elevation: 16,
                    justifyContent: 'center',
                    alignItems: 'center',
                }}>
                    {TABS.filter(t => t.key === activeTab).map(t => (
                        <View key={t.key} style={{ position: 'relative' }}>
                            <Ionicons name={t.activeIcon as any} size={21} color="#fff" />
                            {unreadCounts[t.key] ? (
                                <View style={{
                                    position: 'absolute',
                                    top: -6, right: -8,
                                    backgroundColor: '#ef4444',
                                    borderRadius: 10,
                                    minWidth: 16, height: 16,
                                    justifyContent: 'center', alignItems: 'center',
                                    paddingHorizontal: 3,
                                    borderWidth: 1.5, borderColor: bubbleColor
                                }}>
                                    <Text style={{ color: '#fff', fontSize: 8, fontFamily: 'Geom-Bold' }}>
                                        {unreadCounts[t.key]}
                                    </Text>
                                </View>
                            ) : null}
                        </View>
                    ))}
                </Animated.View>

                {/* Left 2 tabs */}
                {TABS.slice(0, 2).map((tab, i) => renderTab(tab, i, false))}

                {/* Centre FAB button */}
                <Animated.View style={{
                    transform: [{ scale: fabScale }],
                    zIndex: 20,
                    marginHorizontal: 6,
                }}>
                    <TouchableOpacity
                        onPress={toggleFab}
                        activeOpacity={0.85}
                        style={{
                            width: 56,
                            height: 56,
                            borderRadius: 28,
                            backgroundColor: fabOpen ? '#111' : '#ffffff',
                            justifyContent: 'center',
                            alignItems: 'center',
                            marginTop: -20,
                            shadowColor: '#000',
                            shadowOpacity: 0.45,
                            shadowRadius: 12,
                            shadowOffset: { width: 0, height: 6 },
                            elevation: 18,
                            borderWidth: 3,
                            borderColor: fabOpen ? '#fff' : '#e5e7eb',
                        }}
                    >
                        <Animated.View style={{ transform: [{ rotate: fabSpin }] }}>
                            <Ionicons name="add" size={28} color={fabOpen ? '#fff' : '#111'} />
                        </Animated.View>
                    </TouchableOpacity>
                </Animated.View>

                {/* Right 2 tabs */}
                {TABS.slice(2).map((tab, i) => renderTab(tab, i, true))}
            </View>

            {/* Backdrop to close FAB when tapping outside */}
            {fabOpen && (
                <Pressable
                    onPress={toggleFab}
                    style={{
                        position: 'absolute',
                        top: -1000, left: -20,
                        right: -20, bottom: 0,
                        zIndex: 10,
                    }}
                />
            )}
        </View>
    );
}
