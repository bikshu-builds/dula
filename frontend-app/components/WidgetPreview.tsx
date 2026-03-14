/**
 * WidgetPreview.tsx
 *
 * Live preview component that mirrors the exact theme CSS and HTML structure from
 * backend/public/widget/bundle.js – every theme variant is rendered
 * identically to how it will appear on the real chat widget.
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ThemeKey = 'modern' | 'classic' | 'minimal' | 'bold';

export interface WidgetPreviewProps {
    theme: ThemeKey;
    primaryColor: string;
    headerText: string;
    headerTextColor: string;
    headerTextSize: number;
    welcomeMessage: string;
    companyName?: string;
    logoUrl?: string | null;
    logoSize?: number;
    position?: string;
}

// ─── Icons ────────────────────────────────────────────────────────────────────

const SupportIcon = () => (
    <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: '#fff' }} />
);

// ─── Component ────────────────────────────────────────────────────────────────

export default function WidgetPreview({
    theme,
    primaryColor,
    headerText,
    headerTextColor,
    headerTextSize,
    welcomeMessage,
    companyName = 'Support Team',
    logoUrl,
    logoSize = 64, // defaults from config
    position = 'bottom-right',
}: WidgetPreviewProps) {

    // ─── Theme Values (from bundle.js) ────────────────────────────────────────

    // Minimal theme logic: background is white, user bubble/toggle uses primaryColor
    const effectivePrimary = primaryColor || (theme === 'minimal' ? '#374151' : '#4f46e5');
    const effectiveHeaderTxtColor = headerTextColor || '#ffffff';

    // Window / Body backgrounds
    const windowBg = theme === 'bold' ? '#0f172a' : '#ffffff';
    let windowBorder = {};
    if (theme === 'minimal') windowBorder = { borderWidth: 1, borderColor: '#e2e8f0' };
    if (theme === 'bold') windowBorder = { borderWidth: 1, borderColor: '#1e293b' };

    const bodyBg = theme === 'bold' ? '#0f172a' : '#ffffff';

    // Welcome bubble styles
    const welcomeBg = theme === 'minimal' ? '#ffffff' : (theme === 'bold' ? '#f1f5f9' : '#EAEAEA');
    const welcomeColor = theme === 'minimal' ? '#1e293b' : (theme === 'bold' ? '#1e293b' : '#868686');

    // Input area styles
    const inputAreaBg = theme === 'bold' ? '#0f172a' : '#ffffff';
    const inputAreaBorderColor = theme === 'bold' ? '#1e293b' : '#f1f5f9';
    const inputBoxBg = theme === 'bold' ? '#1e293b' : '#f8fafc';
    const inputBoxBorder = theme === 'bold' ? '#1e293b' : '#e2e8f0';
    const placeholderColor = theme === 'bold' ? '#64748b' : '#94a3b8';

    // ─── Header Renderers ─────────────────────────────────────────────────────

    const renderHeader = () => {
        if (theme === 'classic') {
            return (
                <View style={[s.headerClassicContainer, { backgroundColor: effectivePrimary }]}>
                    <View style={s.headerClassicInner}>
                        {/* Three dots - right absolute position */}
                        <View style={s.menuBtnAbsolute}>
                            <View style={s.hamburgerRow}><View style={s.hamburgerDot} /><View style={s.hamburgerDot} /><View style={s.hamburgerDot} /></View>
                        </View>

                        <View style={s.colCenter}>
                            {logoUrl ? (
                                <View style={{ marginBottom: 4 }}>
                                    <View style={{ width: logoSize, height: logoSize, borderRadius: logoSize / 2, backgroundColor: 'white', padding: 4 }}>
                                        {/* Simulate image */}
                                        <View style={{ flex: 1, borderRadius: logoSize / 2, backgroundColor: '#cbd5e1' }} />
                                    </View>
                                </View>
                            ) : null}
                            <Text style={{ fontFamily: 'Geom-ExtraBold', fontSize: headerTextSize, color: effectiveHeaderTxtColor, textAlign: 'center' }}>
                                {headerText || `Talk with Support! 👋`}
                            </Text>
                        </View>
                    </View>
                    {/* The curve trick using an absolute pseudo-element since RN doesn't support 100% 20px radius */}
                    <View style={[s.classicCurve, { backgroundColor: effectivePrimary }]} />
                </View>
            );
        }

        if (theme === 'minimal') {
            return (
                <View style={s.headerMinimal}>
                    <View style={s.rowCenterGap12}>
                        {logoUrl ? (
                            <View style={{ width: logoSize, height: 40, backgroundColor: '#cbd5e1' }} />
                        ) : (
                            <View style={s.minimalAvatar}>
                                <Text style={s.minimalAvatarTxt}>{companyName ? companyName[0].toUpperCase() : 'B'}</Text>
                            </View>
                        )}
                        <Text style={{ fontFamily: 'Geom-Bold', fontSize: 16, color: '#1e293b', margin: 0 }}>
                            {headerText || 'Support'}
                        </Text>
                    </View>
                    <View style={s.menuBtnStatic}>
                        <View style={s.hamburgerRow}><View style={s.hamburgerDotGrey} /><View style={s.hamburgerDotGrey} /><View style={s.hamburgerDotGrey} /></View>
                    </View>
                </View>
            );
        }

        // Modern / Bold
        const isBold = theme === 'bold';
        return (
            <View style={[
                s.headerModern,
                { backgroundColor: isBold ? '#0f172a' : effectivePrimary },
                isBold && { borderBottomWidth: 1, borderBottomColor: '#1e293b' }
            ]}>
                <View style={s.menuBtnAbsolute}>
                    <View style={s.hamburgerRow}><View style={s.hamburgerDot} /><View style={s.hamburgerDot} /><View style={s.hamburgerDot} /></View>
                </View>

                {logoUrl ? (
                    <View style={{ marginBottom: 12, zIndex: 5 }}>
                        <View style={{ width: logoSize, height: logoSize, borderRadius: logoSize / 2, backgroundColor: '#cbd5e1' }} />
                    </View>
                ) : null}

                <View style={{ position: 'relative' }}>
                    <Text style={{ fontFamily: 'Geom-ExtraBold', fontSize: headerTextSize, color: effectiveHeaderTxtColor, textAlign: 'center' }}>
                        {headerText || `Talk with Support! 👋`}
                    </Text>
                </View>
            </View>
        );
    };

    return (
        <View style={[s.window, { backgroundColor: windowBg }, windowBorder]}>
            {/* Header */}
            {renderHeader()}

            {/* Body */}
            <View style={[s.body, { backgroundColor: bodyBg }]}>
                {/* Grid applied over Minimal body */}
                {theme === 'minimal' && (
                    <View style={StyleSheet.absoluteFill}>
                        <View style={s.minimalPattern} />
                    </View>
                )}

                <Text style={s.dateTxt}>Today</Text>

                {/* Support Bubble */}
                <View style={s.messageGroupLeft}>
                    <View style={s.supportAvatar}>
                        <SupportIcon />
                    </View>
                    <View style={[s.bubble, {
                        backgroundColor: welcomeBg,
                        borderWidth: theme === 'minimal' ? 1 : 0,
                        borderColor: '#e2e8f0',
                        borderBottomLeftRadius: 2,
                        shadowOpacity: theme === 'minimal' ? 0.05 : 0,
                        shadowRadius: 2,
                        elevation: theme === 'minimal' ? 1 : 0,
                    }]}>
                        <Text style={{ fontSize: 14, lineHeight: 20, color: welcomeColor, fontFamily: 'Geom-Medium' }}>
                            {welcomeMessage || 'Hello! How can we help you today?'}
                        </Text>
                    </View>
                </View>

                {/* User Bubble */}
                <View style={s.messageGroupRight}>
                    <View style={[s.bubble, { backgroundColor: effectivePrimary, borderBottomRightRadius: 2, maxWidth: '85%' }]}>
                        <Text style={{ fontSize: 14, lineHeight: 20, color: '#fff', fontFamily: 'Geom-Medium' }}>I have a question 😊</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, justifyContent: 'flex-end' }}>
                            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.7)' }} />
                            <Text style={{ fontSize: 10, color: 'rgba(255,255,255,0.7)', fontFamily: 'Geom-Regular' }}>Read</Text>
                        </View>
                    </View>
                </View>
            </View>

            {/* Input Area */}
            <View style={[s.inputArea, { backgroundColor: inputAreaBg, borderTopColor: inputAreaBorderColor }]}>
                <View style={[s.inputBox, { backgroundColor: inputBoxBg, borderColor: inputBoxBorder }]}>
                    <Text style={[s.placeholder, { color: placeholderColor, fontFamily: 'Geom-Regular' }]}>Type your message...</Text>

                    <View style={s.utilRow}>
                        <View style={s.iconGroup}>
                            <Text style={{ fontSize: 13, fontFamily: 'Geom-Bold', color: placeholderColor }}>Aa</Text>
                            <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: placeholderColor }} />
                            <View style={{ width: 18, height: 18, borderRadius: 2, borderWidth: 1.5, borderColor: placeholderColor, transform: [{ rotate: '45deg' }] }} />
                        </View>
                        <View style={s.sendBtn}>
                            {/* Send arrow */}
                            <View style={{ width: 0, height: 0, borderTopWidth: 6, borderBottomWidth: 6, borderLeftWidth: 10, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: placeholderColor }} />
                        </View>
                    </View>
                </View>
            </View>
        </View>
    );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
    window: { flex: 1, borderRadius: 16, overflow: 'hidden', flexDirection: 'column' },

    // Modern / Bold
    headerModern: {
        width: '100%',
        minHeight: 140,
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 24,
        paddingTop: 24,
        paddingBottom: 48,
        borderBottomLeftRadius: 40,
        borderBottomRightRadius: 40,
        position: 'relative',
        zIndex: 10,
    },

    // Classic
    headerClassicContainer: { width: '100%', zIndex: 10 },
    headerClassicInner: {
        width: '100%',
        minHeight: 70,
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 16,
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        zIndex: 11,
    },
    classicCurve: {
        position: 'absolute',
        bottom: -20,
        left: -30,
        right: -30,
        height: 40,
        borderBottomLeftRadius: 300,
        borderBottomRightRadius: 300,
        zIndex: 10,
    },

    // Minimal
    headerMinimal: {
        backgroundColor: '#ffffff',
        width: '100%',
        minHeight: 80,
        paddingHorizontal: 20,
        paddingVertical: 16,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
        position: 'relative',
        zIndex: 10,
    },
    minimalAvatar: {
        width: 32, height: 32,
        borderRadius: 16,
        backgroundColor: '#f1f5f9',
        alignItems: 'center', justifyContent: 'center',
    },
    minimalAvatarTxt: { fontFamily: 'Geom-Bold', fontSize: 14, color: '#64748b' },

    // Menu Bits
    menuBtnAbsolute: { position: 'absolute', top: 20, right: 20 },
    menuBtnStatic: { opacity: 0.8 },
    hamburgerRow: { flexDirection: 'row', gap: 3 },
    hamburgerDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.8)' },
    hamburgerDotGrey: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#64748b' },

    // Utils
    colCenter: { flexDirection: 'column', alignItems: 'center' },
    rowCenterGap12: { flexDirection: 'row', alignItems: 'center', gap: 12 },

    // Body
    body: { flex: 1, padding: 16, overflow: 'hidden', position: 'relative' },
    minimalPattern: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#ffffff',
        opacity: 0.8,
        // Add more "grid-like" appearance if possible, or just a clean light background
    },
    dateTxt: { textAlign: 'center', fontSize: 12, color: '#94a3b8', marginBottom: 24, marginTop: 8, fontFamily: 'Geom-Regular' },

    // Messages
    messageGroupLeft: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 16, gap: 8 },
    messageGroupRight: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end', marginBottom: 16, gap: 8 },

    supportAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#cbd5e1', flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
    bubble: { padding: 12, borderRadius: 12, maxWidth: '85%' },

    // Input area
    inputArea: {
        padding: 16,
        borderTopWidth: 1,
        flexDirection: 'column',
        gap: 8,
    },
    inputBox: {
        display: 'flex',
        alignItems: 'flex-start',
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        position: 'relative',
    },
    placeholder: { fontSize: 14, minHeight: 24 },
    utilRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'transparent', width: '100%' },
    iconGroup: { flexDirection: 'row', gap: 12, alignItems: 'center' },
    sendBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});
