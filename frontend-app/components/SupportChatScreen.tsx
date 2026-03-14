import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    View, Text, TouchableOpacity, StyleSheet,
    FlatList, ActivityIndicator, ScrollView, RefreshControl,
    TextInput, KeyboardAvoidingView, Platform,
    StatusBar, Keyboard, Alert, BackHandler,
    Animated, Image, TouchableWithoutFeedback,
    Modal
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    ArrowLeftIcon,
    UserIcon,
    InformationCircleIcon,
    EllipsisVerticalIcon,
    ChatBubbleLeftRightIcon,
    CheckCircleIcon,
    ArrowPathIcon,
    HandRaisedIcon,
    ArrowsRightLeftIcon,
    PlusIcon,
    XMarkIcon,
    ChevronRightIcon,
    ChevronDownIcon,
    ChevronUpIcon,
    TrashIcon,
    EnvelopeIcon,
    PaperAirplaneIcon,
    PaperClipIcon,
    FaceSmileIcon,
    EllipsisHorizontalIcon,
    BookmarkIcon,
    DocumentDuplicateIcon,
} from "react-native-heroicons/outline";
import { io, Socket } from 'socket.io-client';
import { Swipeable } from 'react-native-gesture-handler';
import api, { decryptMessage, encryptMessage } from '../service/api';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';

const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL || 'http://localhost:5000';

// ─── Palette ──────────────────────────────────────────────────────────────────
const DARK_BLUE = '#0f2d5e';
const ACCENT = '#2563eb';
const BG = '#f4f6fa';

// Random but consistent avatar colours based on chatId
const AVATAR_COLORS = [
    '#6366f1', '#ec4899', '#f59e0b', '#10b981', '#3b82f6',
    '#8b5cf6', '#ef4444', '#14b8a6', '#f97316', '#06b6d4',
];
const getAvatarColor = (id: string) =>
    AVATAR_COLORS[id.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];

const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
};

// ─── Types ────────────────────────────────────────────────────────────────────
interface ChatEntry {
    chatId: string;
    unreadCount: number;
    totalMessages: number;
    projectId?: string;
    lastMessage?: {
        message?: string;
        senderType?: string;
        messageType?: string;
        createdAt?: string;
        projectId?: string;
    };
    metadata?: {
        status?: string;
        isPinned?: boolean;
        userId?: string;
        name?: string;
        email?: string;
        browser?: string;
        os?: string;
        device?: string;
        location?: string;
        history?: any[];
        ip?: string;
        userAgent?: string;
        // Assignment fields
        originalAssignedTo?: string;
        assignedTo?: string;
        assistants?: string[];
        pendingTransfer?: {
            fromId?: string;
            toIds?: string[];
            requestedAt?: string;
        };
        transferHistory?: Array<Array<{
            chatId?: string;
            fromId?: string;
            toId?: string;
            transferredAt?: string;
        }>>;
        rejectedBy?: string[];
    };
}

interface MessageEntry {
    _id: string;
    projectId?: string;
    chatId: string;
    senderType: 'student' | 'support' | 'admin' | 'system';
    senderId?: string;
    messageType: 'text' | 'image' | 'file';
    message?: string;
    fileUrl?: string;
    fileName?: string;
    createdAt: string;
    isEdited?: boolean;
    isBold?: boolean;
    isItalic?: boolean;
    status?: string;
    replyTo?: {
        _id: string;
        message?: string;
        senderType?: string;
        messageType?: string;
        fileUrl?: string;
        fileName?: string;
        isDeleted?: boolean;
    };
    reactions?: { emoji: string; senderId: string; senderType: string; }[];
}

interface QuickReply {
    _id: string;
    title: string;
    message: string;
}

export interface SupportChatScreenProps {
    projectId: string;
    projectName: string;
    onBack: () => void;
    assignedProjects?: any[];
    initialChatId?: string;
}

// ─── Helper ───────────────────────────────────────────────────────────────────
const fmtTime = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    if (isToday) return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';

    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
};

// Always returns HH:MM AM/PM
const fmtFullTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
};

const fmtDate = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return 'Today';

    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';

    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const statusColor: Record<string, string> = {
    pending: '#f59e0b',
    unresolved: '#ef4444',
    resolved: '#22c55e',
};

const senderLabel = (type?: string) => {
    if (type === 'student') return 'User';
    if (type === 'support') return 'Support';
    if (type === 'admin') return 'admin';
    return '';
};

// Helper to strip HTML tags from messages
const stripHtml = (html: string) => {
    if (!html) return '';
    // Basic regex to remove tags and trim whitespace
    return html.replace(/<[^>]*>?/gm, '').trim();
};

// ═══════════════════════════════════════════════════════════════════════════════
//  MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════
export default function SupportChatScreen({ projectId, projectName, onBack, assignedProjects, initialChatId }: SupportChatScreenProps) {
    const userType = 'support';
    const isSupport = true;
    const TOKEN_KEY = 'supportUserToken';
    const USER_KEY = 'supportUser';
    const [chats, setChats] = useState<ChatEntry[]>([]);
    const [loadingChats, setLoadingChats] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [projectLogo, setProjectLogo] = useState<string | null>(null);
    const [currentUserId, setCurrentUserId] = useState<string>('');

    const [selectedChat, setSelectedChat] = useState<ChatEntry | null>(null);
    const selectedChatRef = useRef<ChatEntry | null>(null);
    const [consumedChatId, setConsumedChatId] = useState<string | null>(null);

    const [messages, setMessages] = useState<MessageEntry[]>([]);
    const [loadingMessages, setLoadingMessages] = useState(false);

    const [showInfo, setShowInfo] = useState(false);

    // Quick Replies
    const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);
    const [loadingQR, setLoadingQR] = useState(false);
    const [showQuickReplies, setShowQuickReplies] = useState(false);
    const [showAddQRModal, setShowAddQRModal] = useState(false);
    const [newQRTitle, setNewQRTitle] = useState('');
    const [newQRMessage, setNewQRMessage] = useState('');

    // Message input
    const [inputText, setInputText] = useState('');
    const [sending, setSending] = useState(false);
    const [showInputTools, setShowInputTools] = useState(false);
    const [uploadingFile, setUploadingFile] = useState(false);
    const [isBold, setIsBold] = useState(false);
    const [isItalic, setIsItalic] = useState(false);
    const [showAssignModal, setShowAssignModal] = useState(false);
    const [showActionsMenu, setShowActionsMenu] = useState(false);
    const [projectSupportUsers, setProjectSupportUsers] = useState<any[]>([]);
    const [loadingSupportUsers, setLoadingSupportUsers] = useState(false);
    const [attachedImage, setAttachedImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
    const [replyingTo, setReplyingTo] = useState<MessageEntry | null>(null);
    const [editingMsg, setEditingMsg] = useState<MessageEntry | null>(null);
    const [assigningChat, setAssigningChat] = useState<ChatEntry | null>(null);

    // Per-message context menu
    const [msgContextMenu, setMsgContextMenu] = useState<{ msg: MessageEntry; pageY: number; isAgent: boolean } | null>(null);

    // Assignment tracking
    const [assignmentInfo, setAssignmentInfo] = useState<{
        originalAssistant?: { _id: string; username: string; email?: string | null };
        assignedAssistant?: { _id: string; username: string; email?: string | null };
        transferHistory?: any[][];
        pendingTransfer?: { fromId: string; toIds: string[]; requestedAt: string };
        rejectedBy?: string[];
    } | null>(null);
    const [showActivityModal, setShowActivityModal] = useState(false);
    const [showOwnershipModal, setShowOwnershipModal] = useState(false);

    // Concurrency Locking
    const isInputLocked = useMemo(() => {
        if (!selectedChat) return false;
        // If someone else is assigned, lock the input
        if (assignmentInfo?.assignedAssistant && assignmentInfo.assignedAssistant._id !== currentUserId) {
            return true;
        }
        return false;
    }, [selectedChat, assignmentInfo, currentUserId]);

    const scrollRef = useRef<ScrollView>(null);
    const [socket, setSocket] = useState<Socket | null>(null);

    // Typing indicators
    const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({});
    const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Search & Filter
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState('all'); // all, unread, read, resolved, unresolved

    // Image Preview
    const [previewImage, setPreviewImage] = useState<string | null>(null);

    // Action Menu state
    const [actionMenu, setActionMenu] = useState<{ chat: ChatEntry; y: number } | null>(null);

    // Track open message swipeable to allow only one at a time
    const openSwipeableRef = useRef<any>(null);

    // Multi-select for assign chat
    const [selectedSupportUsers, setSelectedSupportUsers] = useState<string[]>([]);

    // Reply Scrolling & Reactions state
    const messageLayouts = useRef<Record<string, number>>({});
    const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
    const [reactionMenu, setReactionMenu] = useState<{ msg: MessageEntry; pageY: number; pageX: number; isAgent: boolean } | null>(null);

    // Collapsible Header Animation
    const scrollY = useRef(new Animated.Value(0)).current;
    const headerHeight = useRef(new Animated.Value(1)).current; // 1 for visible, 0 for hidden
    const lastScrollY = useRef(0);
    const isHeaderVisible = useRef(true);

    const toggleHeader = useCallback((visible: boolean) => {
        if (isHeaderVisible.current === visible) return;
        isHeaderVisible.current = visible;
        Animated.timing(headerHeight, {
            toValue: visible ? 1 : 0,
            duration: 250,
            useNativeDriver: false,
        }).start();
    }, [headerHeight]);

    const handleScroll = useCallback((event: any) => {
        const currentOffset = event.nativeEvent.contentOffset.y;
        const diff = currentOffset - lastScrollY.current;

        if (currentOffset <= 0) {
            toggleHeader(true);
        } else if (diff > 10 && currentOffset > 100) {
            toggleHeader(false);
        } else if (diff < -15) {
            toggleHeader(true);
        }
        lastScrollY.current = currentOffset;
    }, [toggleHeader]);

    useEffect(() => {
        const loadUser = async () => {
            try {
                const userStr = await AsyncStorage.getItem(USER_KEY);
                if (userStr) {
                    const parsed = JSON.parse(decryptMessage(userStr));
                    setCurrentUserId(parsed?.id || parsed?._id || '');
                }
            } catch (e) {
                console.error('Error loading current user:', e);
            }
        };
        loadUser();
    }, []);

    // Keep ref in sync for socket listeners
    useEffect(() => {
        selectedChatRef.current = selectedChat;
    }, [selectedChat]);

    // Fetch project logo
    useEffect(() => {
        const fetchLogo = async () => {
            try {
                const res = await api.get(`/projects/public/${projectId}`);
                if (res.data.success && res.data.project?.widgetConfig?.logoUrl) {
                    setProjectLogo(res.data.project.widgetConfig.logoUrl);
                }
            } catch (err) {
                console.error('Error fetching project logo:', err);
            }
        };
        if (projectId) fetchLogo();
    }, [projectId]);

    // ── Socket Connection ─────────────────────────────────────────────────────
    useEffect(() => {
        let newSocket: Socket | null = null;

        const initSocket = async () => {
            const token = await AsyncStorage.getItem(TOKEN_KEY);
            if (!token) return;

            newSocket = io(SOCKET_URL, {
                transports: ['websocket'],
                auth: { token }
            });

            newSocket.on('connect', () => {
                // Join project rooms
                if (projectId === 'unified' && assignedProjects) {
                    assignedProjects.forEach(p => {
                        const joinProjectPayload = encryptMessage(JSON.stringify({ projectId: p.projectId }));
                        newSocket?.emit('join_project', { token: joinProjectPayload });
                    });
                } else {
                    const joinProjectPayload = encryptMessage(JSON.stringify({ projectId }));
                    newSocket?.emit('join_project', { token: joinProjectPayload });
                }
            });

            newSocket.on('new_message', (payload: any) => {
                if (!payload || !payload.token) return;
                try {
                    const decrypted = decryptMessage(payload.token);
                    const msg: MessageEntry = JSON.parse(decrypted);

                    const isUnified = projectId === 'unified';
                    const isTargetProject = isUnified
                        ? (assignedProjects?.some(p => p.projectId === msg.projectId))
                        : (msg.projectId === projectId);

                    if (isTargetProject) {
                        const currentOpenChat = selectedChatRef.current;

                        // 1. If this message belongs to the CURRENT open chat thread, append it
                        if (currentOpenChat && msg.chatId === currentOpenChat.chatId) {
                            setMessages(prev => {
                                if (prev.some(m => m._id === msg._id)) return prev;
                                return [...prev, msg];
                            });

                            // 🔥 AUTO-READ: If student sends a message and we are looking at it, mark as read
                            if (msg.senderType === 'student') {
                                (async () => {
                                    try {
                                        const adminStr = await AsyncStorage.getItem(USER_KEY);
                                        let currentUserId: string | null = null;
                                        if (adminStr) {
                                            const parsed = JSON.parse(decryptMessage(adminStr));
                                            currentUserId = parsed?.id || parsed?._id || null;
                                        }
                                        if (currentUserId) {
                                            const token = await AsyncStorage.getItem(TOKEN_KEY);
                                            await api.put(`/messages/${msg.projectId}/${msg.chatId}/mark-read/${currentUserId}`, {}, {
                                                headers: { Authorization: `Bearer ${token}` }
                                            });
                                        }
                                    } catch (err) {
                                        console.error('Failed auto-mark read:', err);
                                    }
                                })();
                            }
                        }

                        // 2. Update the chat list previews and unread counts
                        setChats(prevChats => {
                            const chatIndex = prevChats.findIndex(c => c.chatId === msg.chatId);
                            if (chatIndex > -1) {
                                // Update existing chat in list
                                const updatedChats = [...prevChats];
                                const chat = updatedChats[chatIndex];

                                // Increment unread only if it's from a student AND we aren't currently viewing that chat
                                let newUnreadCount = chat.unreadCount || 0;
                                if (msg.senderType === 'student') {
                                    if (currentOpenChat?.chatId !== msg.chatId) {
                                        newUnreadCount += 1;
                                    } else {
                                        newUnreadCount = 0;
                                    }
                                }

                                updatedChats[chatIndex] = {
                                    ...chat,
                                    lastMessage: {
                                        message: msg.message,
                                        messageType: msg.messageType,
                                        senderType: msg.senderType,
                                        createdAt: msg.createdAt,
                                    },
                                    unreadCount: newUnreadCount,
                                    totalMessages: (chat.totalMessages || 0) + 1,
                                };

                                // Bring to top
                                const [movedChat] = updatedChats.splice(chatIndex, 1);
                                updatedChats.unshift(movedChat);
                                return updatedChats;
                            } else {
                                // New chat not in list yet, trigger manual refetch
                                fetchChats();
                                return prevChats;
                            }
                        });
                    }
                } catch (e) {
                    console.error('Failed to parse new_message:', e);
                }
            });

            newSocket.on('unread_count_update', (payload: any) => {
                if (!payload || !payload.token) return;
                try {
                    const data = JSON.parse(decryptMessage(payload.token));
                    setChats(prevChats => {
                        return prevChats.map(c => {
                            if (c.chatId === data.chatId) {
                                if (selectedChatRef.current?.chatId === data.chatId) {
                                    return { ...c, unreadCount: 0 };
                                }
                                return { ...c, unreadCount: data.unreadCount };
                            }
                            return c;
                        });
                    });
                } catch (e) {
                    console.error('Failed to parse unread_count_update:', e);
                }
            });

            newSocket.on('messages_marked_read', (payload: any) => {
                if (!payload || !payload.token) return;
                try {
                    const data = JSON.parse(decryptMessage(payload.token));

                    // 1. Update total counts in chat list
                    setChats(prevChats => {
                        return prevChats.map(c => {
                            if (c.chatId === data.chatId) {
                                return { ...c, unreadCount: 0 };
                            }
                            return c;
                        });
                    });

                    // 2. Mark all student messages as seen in CURRENT VIEW if open
                    setMessages(prev => prev.map(m => {
                        if (m.chatId === data.chatId && m.senderType === 'student' && m.status !== 'seen') {
                            return { ...m, status: 'seen', readAt: new Date().toISOString() };
                        }
                        return m;
                    }));

                } catch (e) {
                    console.error('Failed to parse messages_marked_read:', e);
                }
            });

            newSocket.on('message_status_updated', (payload: any) => {
                if (!payload || !payload.token) return;
                try {
                    const data = JSON.parse(decryptMessage(payload.token));
                    setMessages(prev => {
                        return prev.map(m => {
                            // If bulk update for a whole chat
                            if (data.bulk && m.chatId === data.chatId) {
                                if (m.senderType === 'student' && m.status !== 'seen') {
                                    return { ...m, status: 'seen', readAt: data.readAt || new Date().toISOString() };
                                }
                            }
                            // If single message update
                            if (!data.bulk && m._id === data.messageId) {
                                return { ...m, status: data.status, readAt: data.readAt };
                            }
                            return m;
                        });
                    });
                } catch (e) {
                    console.error('Failed to parse message_status_updated:', e);
                }
            });

            newSocket.on('chat_pin_updated', (payload: any) => {
                if (!payload || !payload.token) return;
                try {
                    const data = JSON.parse(decryptMessage(payload.token));
                    setChats(prev => {
                        const updated = prev.map(c => {
                            if (c.chatId === data.chatId) {
                                return { ...c, metadata: { ...c.metadata, isPinned: data.isPinned } };
                            }
                            return c;
                        });
                        // Re-sort to respect pin change
                        return [...updated].sort((a, b) => {
                            // High level pin check (simplified from backend, ideally we'd re-fetch or use full priority)
                            const pa = a.metadata?.isPinned ? 0 : 1;
                            const pb = b.metadata?.isPinned ? 0 : 1;
                            if (pa !== pb) return pa - pb;
                            return new Date(b.lastMessage?.createdAt || 0).getTime() - new Date(a.lastMessage?.createdAt || 0).getTime();
                        });
                    });
                } catch (e) { console.error('chat_pin_updated error:', e); }
            });

            newSocket.on('chat_deleted_updated', (payload: any) => {
                if (!payload || !payload.token) return;
                try {
                    const data = JSON.parse(decryptMessage(payload.token));
                    setChats(prev => prev.filter(c => c.chatId !== data.chatId));
                    if (selectedChatRef.current?.chatId === data.chatId) {
                        handleBackToList();
                    }
                } catch (e) { console.error('chat_deleted_updated error:', e); }
            });

            newSocket.on('message_deleted', (payload: any) => {
                if (!payload || !payload.token) return;
                try {
                    const data = JSON.parse(decryptMessage(payload.token));
                    setMessages(prev => prev.filter(m => m._id !== data.messageId));
                } catch (e) { console.error('message_deleted error:', e); }
            });

            newSocket.on('message_updated', (payload: any) => {
                if (!payload || !payload.token) return;
                try {
                    const updated: MessageEntry = JSON.parse(decryptMessage(payload.token));
                    setMessages(prev => prev.map(m => m._id === updated._id ? { ...m, ...updated } : m));
                } catch (e) { console.error('message_updated error:', e); }
            });

            newSocket.on('user_typing', (payload: any) => {
                if (!payload || !payload.token) return;
                try {
                    const decoded = JSON.parse(decryptMessage(payload.token));
                    // Update typing status for this specific chat
                    setTypingUsers(prev => ({ ...prev, [decoded.chatId]: decoded.isTyping }));
                } catch (e) {
                    console.error('Failed to parse user_typing:', e);
                }
            });

            // ── ASSIGNMENT & TRANSFER EVENTS ─────────────────────────────────────────
            newSocket.on('assignment_updated', (data: any) => {
                let decrypted = data;
                if (data.token) {
                    try {
                        decrypted = JSON.parse(decryptMessage(data.token));
                    } catch (e) {
                        console.error('Failed to decrypt assignment_updated:', e);
                        return;
                    }
                }

                if (decrypted.chatId === selectedChatRef.current?.chatId) {
                    // Refresh chat info instantly
                    fetchChatInfoRef.current(decrypted.chatId);
                }
            });

            newSocket.on('transfer_request', (payload: any) => {
                if (!payload?.token) return;
                try {
                    const data = JSON.parse(decryptMessage(payload.token));
                    // Live-update the pending transfer state for the current chat if open
                    if (selectedChatRef.current?.chatId === data.chatId) {
                        fetchChatInfoRef.current(data.chatId);
                    }
                    Alert.alert(
                        'Chat Assigned to You',
                        `Chat ${data.chatId?.slice(-6)} has been assigned to you by ${data.fromName}. Accept?`,
                        [
                            { text: 'Decline', style: 'cancel', onPress: () => handleRejectTransfer(data.projectId, data.chatId) },
                            { text: 'Accept', onPress: () => handleAcceptTransfer(data.projectId, data.chatId) }
                        ]
                    );
                } catch (e) {
                    console.error('transfer_request error:', e);
                }
            });

            newSocket.on('transfer_accepted', (payload: any) => {
                if (!payload?.token) return;
                try {
                    const data = JSON.parse(decryptMessage(payload.token));
                    // Instantly refresh ownership for anyone viewing this chat
                    fetchChatInfoRef.current(data.chatId);
                    Alert.alert('Transfer Complete', `Chat ${data.chatId?.slice(-6)} assignment accepted.`);
                } catch (e) {
                    console.error('transfer_accepted error:', e);
                }
            });

            newSocket.on('transfer_rejected', (payload: any) => {
                if (!payload?.token) return;
                try {
                    const data = JSON.parse(decryptMessage(payload.token));
                    // Instantly refresh ownership for anyone viewing this chat
                    fetchChatInfoRef.current(data.chatId);
                    Alert.alert('Transfer Declined', `${data.rejectedByName || 'Agent'} declined the assignment.`);
                } catch (e) {
                    console.error('transfer_rejected error:', e);
                }
            });

            newSocket.on('assign_chat_ack', (payload: any) => {
                if (!payload?.token) return;
                try {
                    const data = JSON.parse(decryptMessage(payload.token));
                    Alert.alert('Assignment Sent', `Request sent to ${data.targetSupportUserIds?.length || 0} agent(s).`);
                } catch (e) {
                    console.error('assign_chat_ack error:', e);
                }
            });

            setSocket(newSocket);
        };

        initSocket();

        return () => {
            if (newSocket) {
                newSocket.disconnect();
            }
        };
    }, [projectId]);

    // ── Quick Replies Logic ──────────────────────────────────────────────────
    const getCurrentUser = async () => {
        try {
            const adminStr = await AsyncStorage.getItem('admin');
            const supportStr = await AsyncStorage.getItem('supportUser');
            const str = isSupport ? supportStr : adminStr;
            if (!str) return null;
            const parsed = JSON.parse(decryptMessage(str));
            return {
                id: parsed?.id || parsed?._id,
                token: await AsyncStorage.getItem(TOKEN_KEY)
            };
        } catch (err) {
            console.error('getCurrentUser error:', err);
            return null;
        }
    };

    const fetchQuickReplies = useCallback(async () => {
        const user = await getCurrentUser();
        if (!user || !user.id) return;

        setLoadingQR(true);
        try {
            const res = await api.get(`/quick-replies/${user.id}`, {
                headers: { Authorization: `Bearer ${user.token}` }
            });
            setQuickReplies(res.data || []);
        } catch (err) {
            console.error('fetchQuickReplies error:', err);
        } finally {
            setLoadingQR(false);
        }
    }, [projectId]);

    useEffect(() => {
        if (showQuickReplies) fetchQuickReplies();
    }, [showQuickReplies, fetchQuickReplies]);

    const handleAddQuickReply = async () => {
        if (!newQRTitle.trim() || !newQRMessage.trim()) {
            Alert.alert('Error', 'Please provide both title and message.');
            return;
        }

        const user = await getCurrentUser();
        if (!user) return;

        try {
            const res = await api.post('/quick-replies', {
                title: newQRTitle.trim(),
                message: newQRMessage.trim()
            }, {
                headers: { Authorization: `Bearer ${user.token}` }
            });

            setQuickReplies(prev => [res.data, ...prev]);
            setShowAddQRModal(false);
            setNewQRTitle('');
            setNewQRMessage('');
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to add quick reply');
        }
    };

    const handleDeleteQuickReply = async (id: string) => {
        const user = await getCurrentUser();
        if (!user) return;

        try {
            await api.delete(`/quick-replies/${id}`, {
                headers: { Authorization: `Bearer ${user.token}` }
            });
            setQuickReplies(prev => prev.filter(qr => qr._id !== id));
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to delete quick reply');
        }
    };

    // ── Transfer handlers ─────────────────────────────────────────────────────
    const handleAcceptTransfer = async (targetProjectId: string, chatId: string) => {
        try {
            const payload = encryptMessage(JSON.stringify({ projectId: targetProjectId, chatId }));
            socket?.emit('accept_transfer', { token: payload });
        } catch (err) {
            console.error('Failed to accept transfer:', err);
            Alert.alert('Error', 'Failed to accept transfer');
        }
    };

    const handleRejectTransfer = async (targetProjectId: string, chatId: string) => {
        try {
            const payload = encryptMessage(JSON.stringify({ projectId: targetProjectId, chatId }));
            socket?.emit('reject_transfer', { token: payload });
        } catch (err) {
            console.error('Failed to reject transfer:', err);
            Alert.alert('Error', 'Failed to reject transfer');
        }
    };

    // ── Fetch chat assignment info ───────────────────────────────────────────
    // Use a ref so socket listeners always call the latest version (no stale closure)
    const fetchChatInfoRef = useRef<(chatId?: string) => Promise<void>>(async () => { });

    const fetchChatInfo = useCallback(async (chatId?: string) => {
        const targetChatId = chatId || selectedChatRef.current?.chatId;
        if (!targetChatId) return;

        const targetProjectId =
            selectedChatRef.current?.projectId ||
            selectedChatRef.current?.lastMessage?.projectId ||
            projectId;

        try {
            const token = await AsyncStorage.getItem(TOKEN_KEY);
            const res = await api.get(`/messages/project/${targetProjectId}/chat/${targetChatId}/info`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (res.data.success) {
                setAssignmentInfo({
                    originalAssistant: res.data.originalAssignedTo,
                    assignedAssistant: res.data.assignedTo,
                    transferHistory: res.data.transferHistory,
                    pendingTransfer: res.data.pendingTransfer,
                    rejectedBy: res.data.rejectedBy
                });

                // Also sync into chats list for the status pills
                setChats(prev => prev.map(c => {
                    if (c.chatId === targetChatId) {
                        return {
                            ...c,
                            metadata: {
                                ...c.metadata,
                                assignedTo: res.data.assignedTo?._id,
                                originalAssignedTo: res.data.originalAssignedTo?._id,
                                pendingTransfer: res.data.pendingTransfer,
                                rejectedBy: res.data.rejectedBy,
                                transferHistory: res.data.transferHistory,
                            }
                        };
                    }
                    return c;
                }));
            }
        } catch (err) {
            console.error('Fetch chat info failed:', err);
        }
    }, [projectId]);

    // Keep ref in sync so socket listeners always invoke the latest closure
    useEffect(() => {
        fetchChatInfoRef.current = fetchChatInfo;
    }, [fetchChatInfo]);

    // ── Fetch project config (for logo) ──────────────────────────────────────

    // ── Fetch chats ───────────────────────────────────────────────────────────
    const fetchChats = useCallback(async () => {
        setLoadingChats(true);
        try {
            const token = await AsyncStorage.getItem(TOKEN_KEY);
            const res = await api.get(`/messages/project/${projectId}/chats`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.data.success) setChats(res.data.chats);
        } catch (e: any) {
            console.error('fetchChats:', e?.response?.data || e.message);
        } finally {
            setLoadingChats(false);
        }
    }, [projectId]);

    useEffect(() => { fetchChats(); }, [fetchChats]);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await Promise.all([
            fetchChats(),
            projectId ? api.get(`/projects/public/${projectId}`).then(res => {
                if (res.data.success && res.data.project?.widgetConfig?.logoUrl) {
                    setProjectLogo(res.data.project.widgetConfig.logoUrl);
                }
            }).catch(() => {}) : Promise.resolve()
        ]);
        setRefreshing(false);
    }, [fetchChats, projectId]);

    // ── Fetch messages ────────────────────────────────────────────────────────
    const fetchMessages = useCallback(async (chatId: string) => {
        setLoadingMessages(true);
        setMessages([]);
        try {
            const token = await AsyncStorage.getItem(TOKEN_KEY);
            const res = await api.get(`/messages/${projectId}/${chatId}`, {
                headers: { Authorization: `Bearer ${token}` },
                params: { limit: 100, sortOrder: 'asc' },
            });
            if (res.data.success) {
                setMessages(res.data.messages);
            }
        } catch (e: any) {
            console.error('fetchMessages:', e?.response?.data || e.message);
        } finally {
            setLoadingMessages(false);
        }
    }, [projectId]);



    // Auto-scroll to bottom
    useEffect(() => {
        if (!loadingMessages && messages.length > 0) {
            setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 150);
        }
    }, [loadingMessages, messages]);

    // ── Handle Reactions ──────────────────────────────────────────────────────
    const handleReactionPress = async (msg: MessageEntry, emoji: string) => {
        setReactionMenu(null);
        try {
            const token = await AsyncStorage.getItem(TOKEN_KEY);
            const adminStr = await AsyncStorage.getItem(USER_KEY);
            let adminId: string | null = null;
            let senderType = isSupport ? 'support' : 'support'; // Default to support
            if (adminStr) {
                try {
                    const parsed = JSON.parse(decryptMessage(adminStr));
                    adminId = parsed?.id || parsed?._id || null;
                    if (parsed?.role?.toLowerCase() === 'admin') senderType = 'admin';
                } catch { }
            }
            if (!adminId) return;

            // Optimistic update
            setMessages(prev => prev.map(m => {
                if (m._id === msg._id) {
                    const reactions = [...(m.reactions || [])];
                    const existingIdx = reactions.findIndex(r => String(r.senderId) === String(adminId));
                    if (existingIdx >= 0) {
                        if (reactions[existingIdx].emoji === emoji) {
                            reactions.splice(existingIdx, 1);
                        } else {
                            reactions[existingIdx].emoji = emoji;
                        }
                    } else {
                        reactions.push({ emoji, senderId: adminId, senderType });
                    }
                    return { ...m, reactions };
                }
                return m;
            }));

            const targetProjectId = msg.projectId || projectId;
            await api.post(`/messages/${targetProjectId}/${msg.chatId}/${msg._id}/reaction`, {
                emoji, senderId: adminId, senderType
            }, { headers: { Authorization: `Bearer ${token}` } });
        } catch (e: any) {
            console.error('Reaction error', e);
        }
    };

    // ── Message Context Menu Handlers ─────────────────────────────────────────
    const handleMsgDelete = async (msg: MessageEntry) => {
        setMsgContextMenu(null);
        Alert.alert('Delete Message', 'Delete this message for everyone?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete', style: 'destructive',
                onPress: async () => {
                    try {
                        const token = await AsyncStorage.getItem(TOKEN_KEY);
                        const targetProjectId = msg.projectId || selectedChat?.projectId || projectId;
                        await api.delete(`/messages/${targetProjectId}/${msg.chatId}/${msg._id}`, {
                            data: { deleteType: 'everyone' },
                            headers: { Authorization: `Bearer ${token}` }
                        });
                        setMessages(prev => prev.filter(m => m._id !== msg._id));
                    } catch (e: any) {
                        Alert.alert('Error', e?.response?.data?.message || 'Failed to delete message');
                    }
                }
            }
        ]);
    };

    const handleMsgCopy = async (msg: MessageEntry) => {
        setMsgContextMenu(null);
        try {
            const text = msg.message ? stripHtml(decryptMessage(msg.message)) : (msg.messageType === 'image' ? 'Image' : 'File');
            await Clipboard.setStringAsync(text);
        } catch (e) { console.error('Copy error:', e); }
    };

    const handleMsgPinChat = () => {
        setMsgContextMenu(null);
        if (selectedChat) handlePinChat(selectedChat);
    };

    const handleMsgEdit = (msg: MessageEntry) => {
        setMsgContextMenu(null);
        const decoded = (() => { try { return stripHtml(decryptMessage(msg.message || '')); } catch { return ''; } })();
        setInputText(decoded);
        setEditingMsg(msg);
    };

    // ── Send message ──────────────────────────────────────────────────────────
    const handleSend = async () => {
        const text = inputText.trim();
        if ((!text && !attachedImage) || !selectedChat || sending) return;

        setSending(true);
        Keyboard.dismiss();

        try {
            const token = await AsyncStorage.getItem(TOKEN_KEY);
            const adminStr = await AsyncStorage.getItem(USER_KEY);
            let adminId: string | null = null;
            if (adminStr) {
                try {
                    const parsed = JSON.parse(decryptMessage(adminStr));
                    adminId = parsed?.id || parsed?._id || null;
                } catch { }
            }

            const encrypted = encryptMessage(text);

            // Determine sender type based on admin role
            let senderType = isSupport ? 'support' : 'support';
            if (adminStr) {
                try {
                    const parsed = JSON.parse(decryptMessage(adminStr));
                    if (parsed?.role?.toLowerCase() === 'admin') {
                        senderType = 'admin';
                    }
                } catch { }
            }
            const targetProjectId = selectedChat.projectId || selectedChat.lastMessage?.projectId || projectId;

            const replyToId = replyingTo ? replyingTo._id : undefined;

            // Handle Image Upload First
            let uploadedFileUrl = null;
            let uploadedFileName = null;

            if (attachedImage) {
                const formData = new FormData();
                // @ts-ignore
                formData.append('file', {
                    uri: attachedImage.uri,
                    name: attachedImage.fileName || `chat_upload_${Date.now()}.jpg`,
                    type: attachedImage.mimeType || 'image/jpeg',
                });

                const uploadRes = await api.post('/upload', formData, {
                    headers: {
                        'Content-Type': 'multipart/form-data',
                        Authorization: `Bearer ${token}`
                    },
                });

                if (uploadRes.data.success) {
                    uploadedFileUrl = uploadRes.data.fileUrl;
                    uploadedFileName = attachedImage.fileName || 'Image';
                } else {
                    throw new Error('Image upload failed during send.');
                }
            }

            // ── Edit mode: update existing message ───────────────────────────
            if (editingMsg && !attachedImage) {
                const targetProjectId = editingMsg.projectId || selectedChat?.projectId || projectId;
                const encrypted = encryptMessage(text);
                await api.put(`/messages/${targetProjectId}/${editingMsg.chatId}/${editingMsg._id}`, {
                    message: encrypted,
                    messageType: 'text'
                }, { headers: { Authorization: `Bearer ${token}` } });
                setMessages(prev => prev.map(m => m._id === editingMsg._id ? { ...m, message: text, isEdited: true } : m));
                setInputText('');
                setEditingMsg(null);
                setSending(false);
                return;
            }

            // clear inputs after successful upload processing
            setInputText('');
            setAttachedImage(null);
            setReplyingTo(null);

            // Send message (image or text)
            await api.post(`/messages/${targetProjectId}/${selectedChat.chatId}`, {
                senderType,
                senderId: adminId,
                messageType: uploadedFileUrl ? 'image' : 'text',
                message: uploadedFileUrl ? 'Image' : encrypted,
                fileUrl: uploadedFileUrl,
                fileName: uploadedFileName,
                replyTo: replyToId,
                isBold,
                isItalic
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });

            // Removed manual refetch: socket.io handles appending messages in real-time
            // await fetchMessages(selectedChat.chatId);
        } catch (e: any) {
            Alert.alert('Error', e?.response?.data?.message || 'Failed to send message');
        } finally {
            setSending(false);
            setIsBold(false); // Reset bold after sending
        }
    };

    const handlePickAttachment = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            quality: 0.8,
        });

        if (!result.canceled && selectedChat) {
            setAttachedImage(result.assets[0]);
            setShowInputTools(false);
        }
    };

    // ── Typing Indicator Emission ──────────────────────────────────────────
    const emitTyping = (isTyping: boolean) => {
        if (!socket || !selectedChat) return;

        const payload = encryptMessage(JSON.stringify({
            projectId,
            chatId: selectedChat.chatId,
            isTyping,
            userType: userType
        }));
        socket.emit('typing', { token: payload });
    };

    const handleTextChange = (text: string) => {
        setInputText(text);

        if (text.length > 0) {
            emitTyping(true);

            if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
            typingTimeoutRef.current = setTimeout(() => {
                emitTyping(false);
            }, 3000);
        } else {
            emitTyping(false);
            if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        }
    };

    // ── Select chat ───────────────────────────────────────────────────────────
    const handleSelectChat = useCallback(async (chat: ChatEntry) => {
        setSelectedChat(chat);
        setShowInfo(false);
        setAssignmentInfo(null); // Reset assignment info for new chat
        fetchMessages(chat.chatId);
        fetchChatInfoRef.current(chat.chatId); // Always use ref to avoid stale closure

        if (socket) {
            const userStr = await AsyncStorage.getItem(USER_KEY);
            let currentUserId: string | null = null;
            if (userStr) {
                try {
                    const parsed = JSON.parse(decryptMessage(userStr));
                    currentUserId = parsed?.id || parsed?._id || null;
                } catch (e) {
                    console.error('Failed to parse user data:', e);
                }
            }

            const joinPayload = encryptMessage(JSON.stringify({
                projectId,
                chatId: chat.chatId,
                userId: currentUserId,
                userType: userType
            }));
            socket.emit('join_chat', { token: joinPayload });

            // Mark as read
            try {
                if (currentUserId) {
                    const token = await AsyncStorage.getItem(TOKEN_KEY);
                    await api.put(`/messages/${projectId}/${chat.chatId}/mark-read/${currentUserId}`, {}, {
                        headers: { Authorization: `Bearer ${token}` }
                    });

                    // CLEAR UNREAD COUNT: Update state so the list badge disappears immediately
                    setChats(prev => prev.map(c =>
                        c.chatId === chat.chatId ? { ...c, unreadCount: 0 } : c
                    ));
                }
            } catch (err) {
                console.error('Failed to mark messages as read:', err);
            }
        }
    }, [socket, projectId]);

    // ── Handle Initial Chat Selection from Notification ──────────────────────
    useEffect(() => {
        if (initialChatId && initialChatId !== consumedChatId && chats.length > 0 && !selectedChat) {
            const chatToSelect = chats.find(c => c.chatId === initialChatId);
            if (chatToSelect) {
                handleSelectChat(chatToSelect);
                setConsumedChatId(initialChatId);
            }
        }
    }, [initialChatId, consumedChatId, chats, selectedChat, handleSelectChat]);

    const handleBackToList = useCallback(() => {
        setSelectedChat(null);
        setMessages([]);
        setShowInfo(false);
        fetchChats(); // refresh counts
    }, [fetchChats]);

    // ── Hardware Back Button Support ──────────────────────────────────────────
    useEffect(() => {
        const onBackPress = () => {
            if (selectedChat) {
                // If in a message thread, go back to chat list
                handleBackToList();
                return true; // prevent default behavior
            } else {
                // If on chat list, go back to main Products page
                onBack();
                return true; // prevent default behavior
            }
        };

        const backHandler = BackHandler.addEventListener('hardwareBackPress', onBackPress);
        return () => backHandler.remove();
    }, [selectedChat, onBack]);



    const fetchSupportUsers = async (chat?: ChatEntry) => {
        const chatToUse = chat || selectedChat;
        if (!chatToUse) return;
        setLoadingSupportUsers(true);
        const targetProjectId = chatToUse.projectId || chatToUse.lastMessage?.projectId || projectId;
        try {
            const token = await AsyncStorage.getItem(TOKEN_KEY);
            const res = await api.get(`/project-assignments/project/${targetProjectId}/support-users`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data.success) {
                const userStr = await AsyncStorage.getItem(USER_KEY);
                let currentUserId = '';
                if (userStr) {
                    try {
                        const parsed = JSON.parse(decryptMessage(userStr));
                        currentUserId = parsed?.id || parsed?._id || '';
                    } catch (e) { }
                }
                const filtered = res.data.supportUsers.filter((u: any) =>
                    u.supportUser && String(u.supportUser._id) !== currentUserId
                );
                setProjectSupportUsers(filtered);
            }
        } catch (err) {
            console.error('Fetch support users error', err);
        } finally {
            setLoadingSupportUsers(false);
        }
    };

    const handleAssignChat = (targetUserIds: string | string[]) => {
        const chatToAssign = assigningChat || selectedChat;
        if (!chatToAssign || !socket) return;

        const ids = Array.isArray(targetUserIds) ? targetUserIds : [targetUserIds];
        if (ids.length === 0) return;

        const targetProjectId = chatToAssign.projectId || chatToAssign.lastMessage?.projectId || projectId;
        const payload = encryptMessage(JSON.stringify({
            projectId: targetProjectId,
            chatId: chatToAssign.chatId,
            targetSupportUserIds: ids
        }));
        socket.emit('assign_chat', { token: payload });
        setShowAssignModal(false);
        setAssigningChat(null);
        setSelectedSupportUsers([]);
        Alert.alert('Sent', `Assignment request sent to ${ids.length} agent${ids.length > 1 ? 's' : ''}.`);
    };

    const handleToggleResolved = async () => {
        if (!selectedChat) return;
        const currentStatus = selectedChat.metadata?.status || 'pending';
        const newStatus = currentStatus === 'resolved' ? 'unresolved' : 'resolved';

        const targetProjectId = selectedChat.projectId || selectedChat.lastMessage?.projectId || projectId;
        try {
            const token = await AsyncStorage.getItem(TOKEN_KEY);
            await api.patch(
                `/messages/project/${targetProjectId}/chat/${selectedChat.chatId}/status`,
                { status: newStatus },
                { headers: { Authorization: `Bearer ${token}` } },
            );
            // Local update:
            setChats(prev => prev.map(c =>
                c.chatId === selectedChat.chatId ? { ...c, metadata: { ...c.metadata, status: newStatus } } : c
            ));
            setSelectedChat(prev => prev ? { ...prev, metadata: { ...prev.metadata, status: newStatus } } : null);
        } catch (err: any) {
            console.error('Failed to update status:', err);
            Alert.alert('Error', err?.response?.data?.message || 'Failed to update status');
        }
    };

    // ── PIN / DELETE CHAT ───────────────────────────────────────────────────
    const handlePinChat = async (chat: ChatEntry) => {
        const isPinned = !chat.metadata?.isPinned;
        const targetProjectId = chat.projectId || chat.lastMessage?.projectId || projectId;
        try {
            const token = await AsyncStorage.getItem(TOKEN_KEY);
            await api.patch(
                `/messages/project/${targetProjectId}/chat/${chat.chatId}/pin`,
                { isPinned },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            // Re-sorting and state update handled by socket listener
        } catch (err) {
            console.error('Failed to toggle pin:', err);
            Alert.alert('Error', 'Could not update pin status');
        } finally {
            setActionMenu(null);
        }
    };

    const handleShowMenu = useCallback((chat: ChatEntry, y: number) => {
        setActionMenu({ chat, y });
    }, []);

    const handleDeleteChat = async (chat: ChatEntry) => {
        Alert.alert(
            'Delete Chat',
            'Are you sure you want to hide this chat from the list?',
            [
                { text: 'Cancel', style: 'cancel', onPress: () => setActionMenu(null) },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const token = await AsyncStorage.getItem(TOKEN_KEY);
                            await api.delete(
                                `/messages/project/${projectId}/chat/${chat.chatId}`,
                                { headers: { Authorization: `Bearer ${token}` } }
                            );
                            // Removal handled by socket listener
                        } catch (err) {
                            console.error('Failed to delete chat:', err);
                            Alert.alert('Error', 'Could not delete chat');
                        } finally {
                            setActionMenu(null);
                        }
                    }
                }
            ]
        );
    };

    // ── Filtered Chats ────────────────────────────────────────────────────────
    const filteredChats = React.useMemo(() => chats.filter(chat => {
        const query = searchQuery.toLowerCase();
        const name = (chat.metadata?.name || '').toLowerCase();
        const email = (chat.metadata?.email || '').toLowerCase();
        const cid = chat.chatId.toLowerCase();
        const matchesSearch = !searchQuery || name.includes(query) || email.includes(query) || cid.includes(query);
        if (!matchesSearch) return false;

        if (activeFilter === 'unread') return chat.unreadCount > 0;
        if (activeFilter === 'read') return chat.unreadCount === 0;
        if (activeFilter === 'resolved') return chat.metadata?.status === 'resolved';
        if (activeFilter === 'unresolved') return chat.metadata?.status === 'unresolved' || chat.metadata?.status === 'pending';
        return true;
    }), [chats, searchQuery, activeFilter]);

    // ══════════════════════════════════════════════════════════════════════════
    //  RENDER
    // ══════════════════════════════════════════════════════════════════════════
    const totalUnread = chats.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

    return (
        <View style={s.root}>
            {/* ── If no chat selected → show chat list ──────────────────── */}
            {!selectedChat ? (
                <View style={{ flex: 1 }}>
                    {/* Header */}
                    <View style={s.topBar}>
                        <TouchableOpacity onPress={onBack} style={s.backBtn} activeOpacity={0.7}>
                            <ArrowLeftIcon size={20} color={DARK_BLUE} />
                        </TouchableOpacity>
                        <View style={s.topBarInfo}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <Text style={s.topBarTitle}>Chats</Text>
                                {totalUnread > 0 && (
                                    <View style={s.totalBadge}>
                                        <Text style={s.totalBadgeText}>{totalUnread}</Text>
                                    </View>
                                )}
                            </View>
                            <Text style={s.topBarSub}>{projectName} • {chats.length} total</Text>
                        </View>
                    </View>

                    {/* Collapsible Section */}
                    <Animated.View style={{
                        height: headerHeight.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0, 110]
                        }),
                        opacity: headerHeight,
                        overflow: 'hidden'
                    }}>
                        {/* Search Bar */}
                        <View style={s.searchRow}>
                            <View style={s.searchInputContainer} className='mt-2'>
                                <HandRaisedIcon size={16} color="#9ca3af" />
                                <TextInput
                                    style={s.searchInput}
                                    placeholder="Search name, email, or ID..."
                                    value={searchQuery}
                                    onChangeText={setSearchQuery}
                                    placeholderTextColor="#9ca3af"
                                />
                                {searchQuery.length > 0 && (
                                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                                        <XMarkIcon size={16} color="#9ca3af" />
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>

                        {/* Filter Pills */}
                        <View style={{ backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f3f4f6' }}>
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={s.filterScroll}
                            >
                                {['All', 'Unread', 'Read', 'Resolved', 'Unresolved'].map((f) => {
                                    const key = f.toLowerCase();
                                    const active = activeFilter === key;
                                    return (
                                        <TouchableOpacity
                                            key={f}
                                            onPress={() => setActiveFilter(key)}
                                            style={[s.filterPill, active && s.filterPillActive]}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={[s.filterPillText, active && s.filterPillTextActive]}>{f}</Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        </View>
                    </Animated.View>

                    {/* Chat list */}
                    {loadingChats ? (
                        <View style={s.center}>
                            <ActivityIndicator size="large" color={ACCENT} />
                            <Text style={s.loadText}>Loading chats…</Text>
                        </View>
                    ) : filteredChats.length === 0 ? (
                        <View style={s.center}>
                            <HandRaisedIcon size={56} color="#d1d5db" />
                            <Text style={s.emptyTitle}>No matches found</Text>
                            <Text style={s.emptySubText}>Try adjusting your search or filters.</Text>
                            {(searchQuery || activeFilter !== 'all') && (
                                <TouchableOpacity
                                    onPress={() => { setSearchQuery(''); setActiveFilter('all'); }}
                                    style={{ marginTop: 16, backgroundColor: '#f0f4ff', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 }}
                                >
                                    <Text style={{ color: ACCENT, fontFamily: 'Geom-Bold', fontSize: 13 }}>Reset Filters</Text>
                                </TouchableOpacity>
                            )}
                        </View>
                    ) : (
                        <FlatList
                            data={filteredChats}
                            keyExtractor={c => c.chatId}
                            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ACCENT} />}
                            onScroll={handleScroll}
                            scrollEventThrottle={16}
                            contentContainerStyle={{ paddingBottom: 24 }}
                            showsVerticalScrollIndicator={false}
                            removeClippedSubviews={Platform.OS === 'android'}
                            maxToRenderPerBatch={10}
                            windowSize={10}
                            initialNumToRender={8}
                            renderItem={({ item }) => (
                                <ChatRow
                                    chat={item}
                                    onSelect={handleSelectChat}
                                    onMenu={handleShowMenu}
                                    isTyping={!!typingUsers[item.chatId]}
                                />
                            )}
                            ItemSeparatorComponent={() => <View style={cl.separator} />}
                        />
                    )}
                </View>
            ) : (
                /* ── Chat selected → message thread ───────────────────── */
                <KeyboardAvoidingView
                    style={{ flex: 1 }}
                    behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
                    keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 35}
                >
                    {/* Chat header — swaps to WhatsApp-style action bar when a message is selected */}
                    {msgContextMenu ? (
                        <View style={[s.chatHeader, { backgroundColor: '#1e293b' }]}>
                            <View style={s.headerLeft}>
                                <TouchableOpacity onPress={() => setMsgContextMenu(null)} style={s.backBtn} activeOpacity={0.7}>
                                    <Ionicons name="arrow-back" size={22} color="#60a5fa" />
                                </TouchableOpacity>
                                <Text style={[s.chatHeaderName, { color: '#fff', marginLeft: 8 }]}>1</Text>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                                {/* Emoji Reaction */}
                                <TouchableOpacity style={s.iconBtn2} onPress={() => {
                                    const m = msgContextMenu;
                                    setMsgContextMenu(null);
                                    setReactionMenu({ msg: m.msg, pageY: 200, pageX: 0, isAgent: m.isAgent });
                                }}>
                                    <Ionicons name="happy-outline" size={22} color="#fff" />
                                </TouchableOpacity>
                                {/* Reply */}
                                <TouchableOpacity style={s.iconBtn2} onPress={() => { const m = msgContextMenu.msg; setMsgContextMenu(null); setReplyingTo(m); }}>
                                    <Ionicons name="return-up-back-outline" size={22} color="#fff" />
                                </TouchableOpacity>
                                {/* Copy */}
                                {msgContextMenu.msg.messageType === 'text' && (
                                    <TouchableOpacity style={s.iconBtn2} onPress={() => handleMsgCopy(msgContextMenu.msg)}>
                                        <Ionicons name="copy-outline" size={22} color="#fff" />
                                    </TouchableOpacity>
                                )}
                                {/* Edit (agent text messages only) */}
                                {msgContextMenu.isAgent && msgContextMenu.msg.messageType === 'text' && (
                                    <TouchableOpacity style={s.iconBtn2} onPress={() => handleMsgEdit(msgContextMenu.msg)}>
                                        <Ionicons name="create-outline" size={22} color="#fff" />
                                    </TouchableOpacity>
                                )}
                                {/* Delete (agent messages only) */}
                                {msgContextMenu.isAgent && (
                                    <TouchableOpacity style={s.iconBtn2} onPress={() => handleMsgDelete(msgContextMenu.msg)}>
                                        <Ionicons name="trash-outline" size={22} color="#fff" />
                                    </TouchableOpacity>
                                )}
                                {/* Info */}
                                <TouchableOpacity style={s.iconBtn2} onPress={() => {
                                    const msg = msgContextMenu.msg;
                                    setMsgContextMenu(null);
                                    const sender = msg.senderType === 'student' ? 'User' : msg.senderType === 'support' ? 'Support' : 'Admin';
                                    Alert.alert('Message Info', `From: ${sender}\nSent: ${fmtFullTime(msg.createdAt)}\nStatus: ${msg.status || 'sent'}${msg.isEdited ? '\n(edited)' : ''}`);
                                }}>
                                    <Ionicons name="information-circle-outline" size={22} color="#fff" />
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : (
                        <View style={s.chatHeader}>
                            <View style={s.headerLeft}>
                                <TouchableOpacity onPress={handleBackToList} style={s.backBtn} activeOpacity={0.7}>
                                    <ArrowLeftIcon size={18} color={DARK_BLUE} />
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={s.headerUserInfo}
                                    activeOpacity={0.7}
                                    onPress={() => setShowInfo(!showInfo)}
                                >
                                    <View style={s.chatHeaderAvatar}>
                                        <UserIcon size={16} color="#fff" />
                                    </View>
                                    <View style={[s.headerInfoCol, { marginLeft: 10 }]}>
                                        <Text style={s.chatHeaderName} numberOfLines={1}>
                                            {selectedChat.metadata?.name || selectedChat.metadata?.email || selectedChat.chatId.slice(-10).toUpperCase()}
                                        </Text>

                                        <View style={s.badgeRow}>
                                            {/* Assignment Pill */}
                                            {assignmentInfo?.assignedAssistant && (
                                                <View style={s.assignmentPill}>
                                                    <View style={[s.statusDot, { backgroundColor: '#10b981' }]} />
                                                    <Text style={s.assignmentPillText} numberOfLines={1}>
                                                        {assignmentInfo.assignedAssistant.username}
                                                    </Text>
                                                </View>
                                            )}

                                            {/* Transfer Status for Assigner */}
                                            {assignmentInfo?.pendingTransfer?.fromId === currentUserId && (
                                                <View style={[s.assignmentPill, { backgroundColor: '#fff7ed', borderColor: '#ffedd5' }]}>
                                                    <View style={[s.statusDot, { backgroundColor: '#f59e0b' }]} />
                                                    <Text style={[s.assignmentPillText, { color: '#9a3412' }]}>Pending Transfer</Text>
                                                </View>
                                            )}

                                            {!assignmentInfo?.pendingTransfer?.fromId &&
                                                assignmentInfo?.transferHistory?.[assignmentInfo.transferHistory.length - 1]?.length! > 0 &&
                                                assignmentInfo?.transferHistory?.[assignmentInfo.transferHistory.length - 1]?.slice(-1)[0]?.fromId === currentUserId && (
                                                    <View style={[s.assignmentPill, { backgroundColor: '#f0fdf4', borderColor: '#dcfce7' }]}>
                                                        <View style={[s.statusDot, { backgroundColor: '#22c55e' }]} />
                                                        <Text style={[s.assignmentPillText, { color: '#166534' }]}>Transfer Accepted</Text>
                                                    </View>
                                                )}

                                            {!assignmentInfo?.pendingTransfer?.fromId && assignmentInfo?.rejectedBy?.length! > 0 &&
                                                (!assignmentInfo?.transferHistory?.[assignmentInfo.transferHistory.length - 1] ||
                                                    assignmentInfo?.transferHistory?.[assignmentInfo.transferHistory.length - 1]?.length === 0) && (
                                                    <View style={[s.assignmentPill, { backgroundColor: '#fef2f2', borderColor: '#fee2e2' }]}>
                                                        <View style={[s.statusDot, { backgroundColor: '#ef4444' }]} />
                                                        <Text style={[s.assignmentPillText, { color: '#991b1b' }]}>Transfer Declined</Text>
                                                    </View>
                                                )}
                                        </View>
                                    </View>
                                </TouchableOpacity>
                            </View>

                            <View style={s.headerRight}>
                                <TouchableOpacity
                                    onPress={() => setShowOwnershipModal(true)}
                                    style={s.iconBtn2}
                                    activeOpacity={0.7}
                                >
                                    <Ionicons name="time-outline" size={22} color="#64748b" />
                                </TouchableOpacity>

                                <TouchableOpacity
                                    onPress={handleToggleResolved}
                                    style={s.iconBtn2}
                                    activeOpacity={0.7}
                                >
                                    <CheckCircleIcon size={22} color={selectedChat.metadata?.status === 'resolved' ? '#22c55e' : '#9ca3af'} />
                                </TouchableOpacity>

                                <TouchableOpacity
                                    onPress={() => setShowActionsMenu(true)}
                                    style={s.iconBtn2}
                                    activeOpacity={0.7}
                                >
                                    <EllipsisVerticalIcon size={22} color="#64748b" />
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}

                    <View style={{ flex: 1, flexDirection: 'row' }}>
                        {/* ── Message thread ──────────────────────────── */}
                        <View style={{ flex: 1 }}>
                            {loadingMessages ? (
                                <View style={s.center}>
                                    <ActivityIndicator size="large" color={ACCENT} />
                                </View>
                            ) : messages.length === 0 ? (
                                <View style={s.center}>
                                    <ChatBubbleLeftRightIcon size={48} color="#d1d5db" />
                                    <Text style={s.emptyTitle}>No messages</Text>
                                </View>
                            ) : (
                                <ScrollView
                                    ref={scrollRef}
                                    contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10 }}
                                    showsVerticalScrollIndicator={false}
                                >
                                    {(() => {
                                        let lastDateLabel = '';
                                        return messages.map((msg) => {
                                            const currentDateLabel = new Date(msg.createdAt).toDateString();
                                            const showSeparator = currentDateLabel !== lastDateLabel;
                                            lastDateLabel = currentDateLabel;

                                            return (
                                                <React.Fragment key={msg._id}>
                                                    {showSeparator && (
                                                        <View style={mb.dateSeparator}>
                                                            <View style={mb.datePill}>
                                                                <Text style={mb.dateText}>{fmtDate(msg.createdAt).toUpperCase()}</Text>
                                                            </View>
                                                        </View>
                                                    )}
                                                    <View onLayout={(e) => { messageLayouts.current[msg._id] = e.nativeEvent.layout.y; }}>
                                                        <MessageBubble
                                                            msg={msg}
                                                            logo={projectLogo}
                                                            highlighted={highlightedMessageId === msg._id}
                                                            selected={msgContextMenu?.msg._id === msg._id}
                                                            onImagePress={(url) => setPreviewImage(url)}
                                                            onReplyPress={(m) => setReplyingTo(m)}
                                                            onContextMenuOpen={(m, pageY, isAgent) => setMsgContextMenu({ msg: m, pageY, isAgent })}
                                                            onReactionMenuOpen={(m, y, x, isAgent) => setReactionMenu({ msg: m, pageY: y, pageX: x, isAgent })}
                                                            onReplyClick={(msgId) => {
                                                                const y = messageLayouts.current[msgId];
                                                                if (y !== undefined && scrollRef.current) {
                                                                    scrollRef.current.scrollTo({ y: y - 20, animated: true });
                                                                    setHighlightedMessageId(msgId);
                                                                    setTimeout(() => setHighlightedMessageId(null), 2000);
                                                                }
                                                            }}
                                                            onSwipeOpen={(ref) => {
                                                                if (openSwipeableRef.current && openSwipeableRef.current !== ref) {
                                                                    openSwipeableRef.current.close();
                                                                }
                                                                openSwipeableRef.current = ref;
                                                            }}
                                                        />
                                                    </View>
                                                </React.Fragment>
                                            );
                                        });
                                    })()}
                                </ScrollView>
                            )}

                            {/* ── Typing Indicator ─────────────────────────────────── */}
                            {selectedChat && typingUsers[selectedChat.chatId] && (
                                <View style={s.typingWrapper}>
                                    <View style={s.typingBubble}>
                                        <TypingDots color={ACCENT} />
                                    </View>
                                    <Text style={s.typingLabel}>
                                        {selectedChat.metadata?.name || 'User'} is typing...
                                    </Text>
                                </View>
                            )}

                            {/* ── Quick Replies Panel ───────────────────────────── */}
                            {showQuickReplies && (
                                <View style={s.quickRepliesContainer}>
                                    {loadingQR ? (
                                        <View style={{ padding: 10 }}><ActivityIndicator size="small" color={ACCENT} /></View>
                                    ) : (
                                        <ScrollView
                                            horizontal
                                            showsHorizontalScrollIndicator={false}
                                            contentContainerStyle={s.quickRepliesScroll}
                                        >
                                            {quickReplies.map((qr) => (
                                                <View key={qr._id} style={s.quickReplyWrapper}>
                                                    <TouchableOpacity
                                                        style={s.quickReplyPill}
                                                        onPress={() => {
                                                            setInputText(prev => prev ? `${prev} ${qr.message}` : qr.message);
                                                            setShowQuickReplies(false);
                                                            setShowInputTools(false);
                                                        }}
                                                    >
                                                        <Text style={s.quickReplyTitle}>{qr.title}</Text>
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        onPress={() => handleDeleteQuickReply(qr._id)}
                                                        style={s.qrDeleteBtn}
                                                    >
                                                        <XMarkIcon size={16} color="#ef4444" />
                                                    </TouchableOpacity>
                                                </View>
                                            ))}

                                            <TouchableOpacity
                                                style={[s.quickReplyPill, { backgroundColor: ACCENT, borderColor: ACCENT }]}
                                                onPress={() => setShowAddQRModal(true)}
                                            >
                                                <PlusIcon size={18} color="#fff" />
                                                <Text style={[s.quickReplyTitle, { color: '#fff' }]}>New</Text>
                                            </TouchableOpacity>
                                        </ScrollView>
                                    )}
                                </View>
                            )}

                            {/* ── Input Tools (Aa, Smiley, Attachment) ───────────── */}
                            {showInputTools && (
                                <View style={s.toolsToolbar}>
                                    <TouchableOpacity style={s.toolItem} onPress={() => setIsBold(!isBold)}>
                                        <MaterialCommunityIcons
                                            name="format-bold"
                                            size={22}
                                            color={isBold ? ACCENT : "#64748b"}
                                        />
                                    </TouchableOpacity>
                                    <TouchableOpacity style={s.toolItem} onPress={() => setIsItalic(!isItalic)}>
                                        <MaterialCommunityIcons
                                            name="format-italic"
                                            size={22}
                                            color={isItalic ? ACCENT : "#64748b"}
                                        />
                                    </TouchableOpacity>
                                    <TouchableOpacity style={s.toolItem}>
                                        <FaceSmileIcon size={22} color="#64748b" />
                                    </TouchableOpacity>
                                    <TouchableOpacity style={s.toolItem} onPress={handlePickAttachment} disabled={uploadingFile}>
                                        {uploadingFile ? (
                                            <ActivityIndicator size="small" color={ACCENT} />
                                        ) : (
                                            <PaperClipIcon size={24} color="#64748b" style={{ transform: [{ rotate: '45deg' }] }} />
                                        )}
                                    </TouchableOpacity>
                                </View>
                            )}

                            {/* ── Locked Banner ─────────────────────────── */}
                            {isInputLocked && (
                                <View style={{ backgroundColor: '#fff7ed', paddingVertical: 6, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: '#ffedd5', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#f59e0b' }} />
                                    <Text style={{ fontSize: 11, fontFamily: 'Geom-Medium', color: '#9a3412' }}>
                                        {assignmentInfo?.assignedAssistant?.username || 'Another agent'} is currently handling this chat.
                                    </Text>
                                </View>
                            )}

                            {/* ── Replying To Preview ──────────────────────────── */}
                            {replyingTo && (
                                <View style={s.replyingToPreviewContainer}>
                                    <View style={{ flex: 1, paddingRight: 10, borderLeftWidth: 3, borderLeftColor: ACCENT, paddingLeft: 8 }}>
                                        <Text style={s.replyingToHeader}>
                                            Replying to {senderLabel(replyingTo.senderType)}
                                        </Text>
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                            {replyingTo.messageType === 'image' && replyingTo.fileUrl && (
                                                <Image source={{ uri: replyingTo.fileUrl }} style={s.replyPreviewThumbnail} />
                                            )}
                                            <Text style={s.replyingToText} numberOfLines={1}>
                                                {replyingTo.message
                                                    ? (() => { try { return stripHtml(decryptMessage(replyingTo.message)); } catch { return '[Encrypted]'; } })()
                                                    : (replyingTo.messageType === 'image' ? 'Image' : 'File')}
                                            </Text>
                                        </View>
                                    </View>
                                    <TouchableOpacity
                                        style={s.removeReplyingToBtn}
                                        onPress={() => setReplyingTo(null)}
                                        disabled={sending}
                                    >
                                        <XMarkIcon size={24} color="#9ca3af" />
                                    </TouchableOpacity>
                                </View>
                            )}

                            {/* ── Attached Image Preview ──────────────────────────── */}
                            {attachedImage && (
                                <View style={s.attachedImagePreviewContainer}>
                                    <Image source={{ uri: attachedImage.uri }} style={s.attachedImagePreview} />
                                    <TouchableOpacity
                                        style={s.removeAttachedImageBtn}
                                        onPress={() => setAttachedImage(null)}
                                        disabled={sending}
                                    >
                                        <XMarkIcon size={24} color="#ef4444" />
                                    </TouchableOpacity>
                                </View>
                            )}

                            {/* ── Input bar ─────────────────────────────── */}
                            <View style={[
                                s.inputBar,
                                attachedImage && { borderTopWidth: 0 },
                                isInputLocked && { backgroundColor: '#f9fafb', opacity: 0.8 }
                            ]}>
                                <TouchableOpacity
                                    onPress={() => {
                                        const nextState = !showInputTools;
                                        setShowInputTools(nextState);
                                        setShowQuickReplies(nextState);
                                    }}
                                    style={[s.toolToggleBtn, showInputTools && { backgroundColor: '#f3f4f6' }]}
                                    activeOpacity={0.7}
                                    disabled={isInputLocked}
                                >
                                    {showInputTools
                                        ? <ChevronDownIcon size={24} color={ACCENT} />
                                        : <ChevronUpIcon size={24} color={isInputLocked ? '#d1d5db' : '#9ca3af'} />}
                                </TouchableOpacity>

                                <TextInput
                                    style={[
                                        s.input,
                                        isBold && { fontWeight: 'bold' },
                                        isItalic && { fontStyle: 'italic' },
                                        isInputLocked && { backgroundColor: '#f3f4f6', color: '#9ca3af' }
                                    ]}
                                    value={inputText}
                                    onChangeText={handleTextChange}
                                    placeholder={isInputLocked
                                        ? `Handled by ${assignmentInfo?.assignedAssistant?.username || 'another agent'}`
                                        : `Reply to ${selectedChat.metadata?.name || 'user'}…`
                                    }
                                    placeholderTextColor="#9ca3af"
                                    multiline
                                    maxLength={5000}
                                    editable={!isInputLocked && !sending}
                                />
                                <TouchableOpacity
                                    onPress={handleSend}
                                    disabled={(!inputText.trim() && !attachedImage) || sending || isInputLocked}
                                    style={[
                                        s.sendBtn,
                                        ((!inputText.trim() && !attachedImage) || sending || isInputLocked) && { opacity: 0.4 }
                                    ]}
                                    activeOpacity={0.8}
                                >
                                    {sending
                                        ? <ActivityIndicator size="small" color="#fff" />
                                        : <PaperAirplaneIcon size={18} color="#fff" />}
                                </TouchableOpacity>
                            </View>
                        </View>

                        {/* ── Info panel (toggle) ──────────────────────── */}
                        {showInfo && <InfoPanel chat={selectedChat} />}
                    </View>
                </KeyboardAvoidingView>
            )}

            {/* ── Image Preview Modal ──────────────────────── */}
            <Modal
                visible={!!previewImage}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setPreviewImage(null)}
            >
                <View style={s.modalOverlay}>
                    <TouchableOpacity
                        style={s.modalClose}
                        onPress={() => setPreviewImage(null)}
                    >
                        <XMarkIcon size={30} color="#fff" />
                    </TouchableOpacity>

                    {previewImage && (
                        <Image
                            source={{ uri: previewImage }}
                            style={s.fullImage}
                            resizeMode="contain"
                        />
                    )}
                </View>
            </Modal>

            {/* ── Chat Ownership Modal ──────────────────────── */}
            <Modal
                visible={showOwnershipModal}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setShowOwnershipModal(false)}
            >
                <TouchableOpacity style={s.modalOverlay} activeOpacity={1} onPress={() => setShowOwnershipModal(false)}>
                    <TouchableWithoutFeedback>
                        <View style={s.ownershipModalContent}>
                            <View style={s.ownershipModalHeader}>
                                <Text style={s.ownershipModalTitle}>CHAT OWNERSHIP</Text>
                                <TouchableOpacity onPress={() => setShowOwnershipModal(false)}>
                                    <XMarkIcon size={20} color="#9ca3af" />
                                </TouchableOpacity>
                            </View>

                            <ScrollView style={s.ownershipModalScroll} showsVerticalScrollIndicator={false}>
                                <View style={s.ownershipModalBody}>
                                    {/* Original Assignee */}
                                    <Text style={s.ownershipSectionTitle}>ORIGINAL ASSIGNEE</Text>
                                    <View style={[s.assigneeCard, { backgroundColor: '#fffbf2', borderColor: '#fef3c7' }]}>
                                        <View style={[s.avatarPill, { backgroundColor: '#f59e0b' }]}>
                                            <Text style={s.avatarPillText}>
                                                {assignmentInfo?.originalAssistant ? getInitials(assignmentInfo.originalAssistant.username) : '?'}
                                            </Text>
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={s.assigneeName}>
                                                {assignmentInfo?.originalAssistant?.username || 'Unassigned'}
                                            </Text>
                                            {assignmentInfo?.originalAssistant?.email && (
                                                <Text style={s.assigneeEmail}>
                                                    {currentUserId === assignmentInfo?.assignedAssistant?._id
                                                        ? assignmentInfo.originalAssistant.email.replace(/(.{2})(.*)(@.*)/, '$1***$3')
                                                        : assignmentInfo.originalAssistant.email}
                                                </Text>
                                            )}
                                        </View>
                                    </View>

                                    {/* Active Assignee */}
                                    <Text style={[s.ownershipSectionTitle, { marginTop: 20, color: ACCENT }]}>ACTIVE ASSIGNEE</Text>
                                    <View style={[s.assigneeCard, { backgroundColor: '#eff6ff', borderColor: '#dbeafe' }]}>
                                        <View style={[s.avatarPill, { backgroundColor: ACCENT }]}>
                                            <Text style={s.avatarPillText}>
                                                {assignmentInfo?.assignedAssistant ? getInitials(assignmentInfo.assignedAssistant.username) : '?'}
                                            </Text>
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={s.assigneeName}>
                                                {assignmentInfo?.assignedAssistant?.username || 'Unassigned'}
                                            </Text>
                                            {assignmentInfo?.assignedAssistant?.email && (
                                                <Text style={s.assigneeEmail}>{assignmentInfo.assignedAssistant.email}</Text>
                                            )}
                                        </View>
                                        {assignmentInfo?.assignedAssistant && (
                                            <Ionicons name="shield-checkmark-outline" size={20} color={ACCENT} />
                                        )}
                                    </View>

                                    {/* Transfer History */}
                                    {assignmentInfo?.transferHistory && assignmentInfo.transferHistory[assignmentInfo.transferHistory.length - 1]?.length > 0 && (
                                        <>
                                            <Text style={[s.ownershipSectionTitle, { marginTop: 20, color: '#6b7280' }]}>TRANSFER HISTORY</Text>
                                            <View style={s.transferHistoryList}>
                                                {(assignmentInfo.transferHistory[assignmentInfo.transferHistory.length - 1] || []).slice().reverse().map((t: any, i: number) => (
                                                    <View key={i} style={s.transferItem}>
                                                        <View style={s.transferTimeline}>
                                                            <View style={s.transferDot} />
                                                            {i < assignmentInfo.transferHistory![assignmentInfo.transferHistory!.length - 1].length - 1 && (
                                                                <View style={s.transferLine} />
                                                            )}
                                                        </View>
                                                        <View style={s.transferInfo}>
                                                            <Text style={s.transferText}>
                                                                <Text style={{ fontFamily: 'Geom-Bold' }}>{t.fromName || 'Agent'}</Text>
                                                                {' → '}
                                                                <Text style={{ fontFamily: 'Geom-Bold' }}>{t.toName || 'Agent'}</Text>
                                                            </Text>
                                                            {t.toEmail && <Text style={s.transferEmail}>{t.toEmail}</Text>}
                                                            <Text style={s.transferTime}>
                                                                {new Date(t.transferredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                ))}
                                            </View>
                                        </>
                                    )}
                                </View>
                            </ScrollView>
                        </View>
                    </TouchableWithoutFeedback>
                </TouchableOpacity>
            </Modal>

            {/* ── Reaction Menu Modal ──────────────────────── */}
            <Modal
                visible={!!reactionMenu}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setReactionMenu(null)}
            >
                <TouchableWithoutFeedback onPress={() => setReactionMenu(null)}>
                    <View style={s.reactionModalDimmer}>
                        {reactionMenu && (
                            <View
                                style={[
                                    s.reactionMenuPill,
                                    { top: Math.max(50, reactionMenu.pageY - 60) }, // Float above message
                                    reactionMenu.isAgent ? { right: 16 } : { left: 16 } // Align left/right based on sender
                                ]}
                            >
                                {['👍', '❤️', '😂', '😮', '😢', '🙏'].map(emoji => (
                                    <TouchableOpacity
                                        key={emoji}
                                        style={s.reactionEmojiBtn}
                                        onPress={() => {
                                            handleReactionPress(reactionMenu.msg, emoji);
                                        }}
                                    >
                                        <Text style={s.reactionEmojiText}>{emoji}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}
                    </View>
                </TouchableWithoutFeedback>
            </Modal>



            {/* ── Chat Actions Modal ────────── */}
            <Modal
                visible={showActionsMenu}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setShowActionsMenu(false)}
            >
                <TouchableWithoutFeedback onPress={() => setShowActionsMenu(false)}>
                    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' }}>
                        <TouchableWithoutFeedback>
                            <View style={{ backgroundColor: '#fff', borderRadius: 16, width: 280, padding: 16 }}>
                                <Text style={{ fontSize: 18, fontFamily: 'Geom-Bold', color: DARK_BLUE, marginBottom: 20 }}>Chat Actions</Text>

                                <TouchableOpacity
                                    style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' }}
                                    onPress={() => {
                                        setShowActionsMenu(false);
                                        if (selectedChat) {
                                            setAssigningChat(selectedChat);
                                            fetchSupportUsers(selectedChat);
                                        }
                                        setShowAssignModal(true);
                                    }}
                                >
                                    <ArrowsRightLeftIcon size={20} color={ACCENT} style={{ marginRight: 12 }} />
                                    <Text style={{ fontSize: 16, fontFamily: 'Geom-Medium', color: '#374151' }}>Assign Chat</Text>
                                </TouchableOpacity>



                                <TouchableOpacity
                                    style={{ marginTop: 10, paddingVertical: 12, alignItems: 'center' }}
                                    onPress={() => setShowActionsMenu(false)}
                                >
                                    <Text style={{ color: '#9ca3af', fontFamily: 'Geom-Medium' }}>Cancel</Text>
                                </TouchableOpacity>
                            </View>
                        </TouchableWithoutFeedback>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>

            {/* ── Assign Chat Modal (Multi-Select) ────────── */}
            <Modal
                visible={showAssignModal}
                transparent={true}
                animationType="slide"
                onRequestClose={() => {
                    setShowAssignModal(false);
                    setSelectedSupportUsers([]);
                }}
            >
                <TouchableWithoutFeedback onPress={() => {
                    setShowAssignModal(false);
                    setSelectedSupportUsers([]);
                }}>
                    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
                        <TouchableWithoutFeedback>
                            <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, height: '70%' }}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                                    <Text style={{ fontSize: 20, fontFamily: 'Geom-Bold', color: DARK_BLUE }}>Assign to Agents</Text>
                                    <TouchableOpacity onPress={() => {
                                        setShowAssignModal(false);
                                        setSelectedSupportUsers([]);
                                    }}>
                                        <XMarkIcon size={24} color="#64748b" />
                                    </TouchableOpacity>
                                </View>

                                {/* Selected count */}
                                {selectedSupportUsers.length > 0 && (
                                    <View style={{ marginBottom: 12 }}>
                                        <Text style={{ fontSize: 14, fontFamily: 'Geom-Regular', color: '#64748b' }}>
                                            {selectedSupportUsers.length} agent{selectedSupportUsers.length > 1 ? 's' : ''} selected
                                        </Text>
                                    </View>
                                )}

                                {loadingSupportUsers ? (
                                    <ActivityIndicator size="large" color={ACCENT} style={{ marginTop: 20 }} />
                                ) : (
                                    <FlatList
                                        data={projectSupportUsers}
                                        keyExtractor={(item) => item.supportUser?._id || Math.random().toString()}
                                        renderItem={({ item }) => {
                                            if (!item.supportUser) return null;
                                            const isSelected = selectedSupportUsers.includes(item.supportUser._id);
                                            return (
                                                <TouchableOpacity
                                                    style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}
                                                    onPress={() => {
                                                        setSelectedSupportUsers(prev => {
                                                            if (prev.includes(item.supportUser._id)) {
                                                                return prev.filter(id => id !== item.supportUser._id);
                                                            } else {
                                                                return [...prev, item.supportUser._id];
                                                            }
                                                        });
                                                    }}
                                                >
                                                    {/* Checkbox */}
                                                    <View style={{ marginRight: 12, alignItems: 'center', justifyContent: 'center' }}>
                                                        <CheckCircleIcon
                                                            size={24}
                                                            color={isSelected ? ACCENT : '#d1d5db'}
                                                        />
                                                    </View>

                                                    {/* Avatar */}
                                                    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center', marginRight: 12 }}>
                                                        <UserIcon size={20} color={ACCENT} />
                                                    </View>

                                                    {/* User info */}
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={{ fontSize: 16, fontFamily: 'Geom-Bold', color: '#111827' }}>{item.supportUser.username}</Text>
                                                        <Text style={{ fontSize: 12, fontFamily: 'Geom-Regular', color: '#64748b' }}>{item.supportUser.email}</Text>
                                                    </View>
                                                </TouchableOpacity>
                                            );
                                        }}
                                        ListEmptyComponent={() => (
                                            <View style={{ alignItems: 'center', marginTop: 40 }}>
                                                <Text style={{ color: '#9ca3af', fontFamily: 'Geom-Regular' }}>No agents available</Text>
                                            </View>
                                        )}
                                    />
                                )}

                                {/* Action Buttons */}
                                <View style={{ marginTop: 16, gap: 12 }}>
                                    <TouchableOpacity
                                        style={{
                                            backgroundColor: selectedSupportUsers.length > 0 ? ACCENT : '#d1d5db',
                                            paddingVertical: 14,
                                            borderRadius: 12,
                                            alignItems: 'center',
                                            justifyContent: 'center'
                                        }}
                                        disabled={selectedSupportUsers.length === 0}
                                        onPress={() => {
                                            if (selectedSupportUsers.length > 0) {
                                                handleAssignChat(selectedSupportUsers);
                                                setSelectedSupportUsers([]);
                                                setShowAssignModal(false);
                                            }
                                        }}
                                    >
                                        <Text style={{ color: '#fff', fontFamily: 'Geom-Bold', fontSize: 16 }}>
                                            Assign to {selectedSupportUsers.length} Agent{selectedSupportUsers.length > 1 ? 's' : ''}
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={{
                                            paddingVertical: 12,
                                            borderRadius: 12,
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            borderWidth: 1,
                                            borderColor: '#e5e7eb'
                                        }}
                                        onPress={() => {
                                            setSelectedSupportUsers([]);
                                        }}
                                    >
                                        <Text style={{ color: '#64748b', fontFamily: 'Geom-Medium', fontSize: 14 }}>
                                            Clear Selection
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </TouchableWithoutFeedback>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>

            {/* ── Activity Modal (Assignment History) ───────────────────────────── */}
            <Modal
                visible={showActivityModal}
                transparent={true}
                animationType="slide"
                onRequestClose={() => setShowActivityModal(false)}
            >
                <TouchableWithoutFeedback onPress={() => setShowActivityModal(false)}>
                    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
                        <TouchableWithoutFeedback>
                            <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, maxHeight: '80%' }}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                                    <Text style={{ fontSize: 18, fontFamily: 'Geom-Bold', color: DARK_BLUE }}>Assignment Activity</Text>
                                    <TouchableOpacity onPress={() => setShowActivityModal(false)}>
                                        <XMarkIcon size={24} color="#64748b" />
                                    </TouchableOpacity>
                                </View>

                                <ScrollView style={{ maxHeight: 400 }}>
                                    {/* Current State */}
                                    <View style={{ marginBottom: 16 }}>
                                        <Text style={{ fontSize: 12, color: '#6b7280', fontFamily: 'Geom-Medium', marginBottom: 8 }}>CURRENT STATE</Text>
                                        <View style={{ backgroundColor: '#f3f4f6', padding: 12, borderRadius: 8 }}>
                                            <Text style={{ fontSize: 13, fontFamily: 'Geom-Regular' }}>
                                                <Text style={{ fontFamily: 'Geom-Bold' }}>Original Assistant:</Text> {assignmentInfo?.originalAssistant?.username || 'None'}
                                            </Text>
                                            <Text style={{ fontSize: 13, fontFamily: 'Geom-Regular', marginTop: 4 }}>
                                                <Text style={{ fontFamily: 'Geom-Bold' }}>Current Assistant:</Text> {assignmentInfo?.assignedAssistant?.username || 'Unassigned'}
                                            </Text>
                                            {assignmentInfo?.pendingTransfer && (
                                                <Text style={{ fontSize: 13, fontFamily: 'Geom-Regular', marginTop: 4, color: '#f59e0b' }}>
                                                    ⏳ Pending assignment to {assignmentInfo.pendingTransfer.toIds?.length || 0} agent(s)
                                                </Text>
                                            )}
                                        </View>
                                    </View>

                                    {/* Transfer History */}
                                    {selectedChat?.metadata?.transferHistory && selectedChat.metadata.transferHistory.length > 0 && (
                                        <View>
                                            <Text style={{ fontSize: 12, color: '#6b7280', fontFamily: 'Geom-Medium', marginBottom: 8 }}>TRANSFER HISTORY</Text>
                                            {selectedChat.metadata.transferHistory.flat().map((entry: any, idx: number) => (
                                                <View key={idx} style={{ flexDirection: 'row', marginBottom: 8, padding: 10, backgroundColor: '#f9fafb', borderRadius: 6 }}>
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={{ fontSize: 12, fontFamily: 'Geom-Medium' }}>
                                                            From: {entry.fromId ? entry.fromId.slice(-6) : 'Unknown'} → To: {entry.toId ? entry.toId.slice(-6) : 'Unknown'}
                                                        </Text>
                                                        <Text style={{ fontSize: 10, color: '#9ca3af', marginTop: 2 }}>
                                                            {entry.transferredAt ? new Date(entry.transferredAt).toLocaleString() : 'N/A'}
                                                        </Text>
                                                    </View>
                                                </View>
                                            ))}
                                        </View>
                                    )}

                                    {/* Rejected By */}
                                    {selectedChat?.metadata?.rejectedBy && selectedChat.metadata.rejectedBy.length > 0 && (
                                        <View style={{ marginTop: 16 }}>
                                            <Text style={{ fontSize: 12, color: '#6b7280', fontFamily: 'Geom-Medium', marginBottom: 8 }}>REJECTED BY</Text>
                                            <Text style={{ fontSize: 12, fontFamily: 'Geom-Regular', color: '#ef4444' }}>
                                                {selectedChat.metadata.rejectedBy.map((id: string) => id.slice(-6)).join(', ')}
                                            </Text>
                                        </View>
                                    )}
                                </ScrollView>
                            </View>
                        </TouchableWithoutFeedback>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>

            {/* ── Action Menu Dropdown (Floating) ──────────────────────── */}
            {
                actionMenu && (
                    <TouchableWithoutFeedback onPress={() => setActionMenu(null)}>
                        <View style={StyleSheet.absoluteFill}>
                            <View style={[menu.dropdownContainer, { top: Math.max(100, actionMenu.y - 20) }]}>
                                <View style={menu.dropdown}>
                                    <TouchableOpacity
                                        style={menu.item}
                                        onPress={() => handlePinChat(actionMenu.chat)}
                                    >
                                        <BookmarkIcon
                                            size={18}
                                            color={ACCENT}
                                        />
                                        <Text style={menu.itemText}>
                                            {actionMenu.chat.metadata?.isPinned ? 'Unpin' : 'Pin'}
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[menu.item, { borderBottomWidth: 0 }]}
                                        onPress={() => handleDeleteChat(actionMenu.chat)}
                                    >
                                        <TrashIcon size={18} color="#ef4444" />
                                        <Text style={[menu.itemText, { color: '#ef4444' }]}>Delete</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    </TouchableWithoutFeedback>
                )
            }

            {/* ── Add Quick Reply Modal ───────────────────────────────── */}
            <Modal visible={showAddQRModal} transparent animationType="fade" onRequestClose={() => setShowAddQRModal(false)}>
                <View style={qrm.overlay}>
                    <View style={qrm.content}>
                        <View style={qrm.header}>
                            <Text style={qrm.title}>New Quick Reply</Text>
                            <TouchableOpacity onPress={() => setShowAddQRModal(false)}>
                                <XMarkIcon size={24} color="#64748b" />
                            </TouchableOpacity>
                        </View>

                        <Text style={qrm.label}>Short Title</Text>
                        <TextInput
                            style={qrm.input}
                            placeholder="e.g. Greeting"
                            value={newQRTitle}
                            onChangeText={setNewQRTitle}
                        />

                        <Text style={qrm.label}>Message Content</Text>
                        <TextInput
                            style={[qrm.input, { height: 100, textAlignVertical: 'top' }]}
                            placeholder="Type your reply here..."
                            multiline
                            value={newQRMessage}
                            onChangeText={setNewQRMessage}
                        />

                        <TouchableOpacity style={qrm.saveBtn} onPress={handleAddQuickReply}>
                            <Text style={qrm.saveBtnText}>Save Reply</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </View >
    );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  SUB-COMPONENTS
// ═══════════════════════════════════════════════════════════════════════════════

// ── Chat Row ──────────────────────────────────────────────────────────────────
const ChatRow = React.memo(function ChatRow({ chat, onSelect, onMenu, isTyping }: { chat: ChatEntry; onSelect: (chat: ChatEntry) => void; onMenu: (chat: ChatEntry, y: number) => void; isTyping?: boolean }) {
    const handlePress = () => onSelect(chat);
    const displayName = chat.metadata?.name || chat.metadata?.email || chat.chatId.slice(-10).toUpperCase();
    const avatarBg = getAvatarColor(chat.chatId);

    // Check status
    const status = chat.metadata?.status || 'pending';
    const isResolved = status === 'resolved';

    // Check active
    const lastMsgDate = chat.lastMessage?.createdAt ? new Date(chat.lastMessage.createdAt).getTime() : 0;
    const isActive = (Date.now() - lastMsgDate) < 5 * 60 * 1000;

    // Formatting last message text
    const lastText = chat.lastMessage?.messageType === 'text' && chat.lastMessage.message
        ? (() => {
            const raw = chat.lastMessage!.message!;
            try {
                const dec = stripHtml(decryptMessage(raw));
                return dec.length > 40 ? dec.slice(0, 40) + '…' : dec;
            } catch (err) {
                return '[Encrypted]';
            }
        })()
        : chat.lastMessage?.messageType === 'image' ? '📷 Image'
            : chat.lastMessage?.messageType === 'file' ? '📎 File'
                : 'No messages';

    return (
        <TouchableOpacity style={cl.row} onPress={handlePress} activeOpacity={0.6}>
            {/* Avatar */}
            <View style={[cl.avatar, { backgroundColor: avatarBg + '25' }]}>
                <UserIcon size={24} color={avatarBg} />
                {isActive && <View style={cl.activeDot} />}
            </View>

            {/* Name + preview */}
            <View style={cl.textCol}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={cl.name} numberOfLines={1}>
                        {displayName}
                    </Text>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                    <CheckCircleIcon
                        size={14}
                        color={isResolved ? '#22c55e' : '#ef4444'}
                        style={{ marginRight: 4 }}
                    />
                    {isTyping ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <TypingDots color={ACCENT} size={4} />
                            <Text style={[cl.preview, { color: ACCENT, fontWeight: 'bold', marginLeft: 6 }]}>Typing...</Text>
                        </View>
                    ) : (
                        <Text style={cl.preview} numberOfLines={1}>{lastText}</Text>
                    )}
                </View>
            </View>

            {/* Right column: menu + time + badge */}
            <View style={cl.rightCol}>
                <TouchableOpacity
                    onPress={(e) => {
                        e.stopPropagation();
                        // Get coordinates of the touch
                        const y = e.nativeEvent.pageY;
                        onMenu(chat, y);
                    }}
                    style={{ padding: 0 }}
                >
                    <EllipsisHorizontalIcon size={20} color="#9a8c8cff" />
                </TouchableOpacity>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    {chat.metadata?.isPinned && (
                        <BookmarkIcon
                            size={14}
                            color={ACCENT}
                            style={{ transform: [{ rotate: '45deg' }] }}
                        />
                    )}
                    <Text style={cl.time}>
                        {chat.lastMessage?.createdAt ? fmtTime(chat.lastMessage.createdAt) : ''}
                    </Text>
                </View>

                {chat.unreadCount > 0 ? (
                    <View style={cl.badge}>
                        <Text style={cl.badgeText}>{chat.unreadCount}</Text>
                    </View>
                ) : (
                    <View style={{ height: 20 }} />
                )}
            </View>
        </TouchableOpacity>
    );
});

// ── Status Ticks ─────────────────────────────────────────────────────────────
const StatusTicks = ({ status }: { status?: string }) => {
    if (status === 'seen') {
        return <CheckCircleIcon size={14} color="#34b7f1" />;
    }
    if (status === 'delivered') {
        return <CheckCircleIcon size={14} color="rgba(255,255,255,0.5)" />;
    }
    return <CheckCircleIcon size={14} color="rgba(255,255,255,0.5)" />;
};

// ── Message Bubble ────────────────────────────────────────────────────────────
const MessageBubble = React.memo(function MessageBubble({ msg, logo, highlighted, selected, onImagePress, onReplyPress, onReplyClick, onReactionMenuOpen, onContextMenuOpen, onSwipeOpen }: { msg: MessageEntry; logo?: string | null; highlighted?: boolean; selected?: boolean; onImagePress?: (url: string) => void; onReplyPress?: (msg: MessageEntry) => void; onReplyClick?: (msgId: string) => void; onReactionMenuOpen?: (msg: MessageEntry, pageY: number, pageX: number, isAgent: boolean) => void; onContextMenuOpen?: (msg: MessageEntry, pageY: number, isAgent: boolean) => void; onSwipeOpen?: (ref: any) => void }) {
    const isSystem = msg.senderType === 'system';
    const isAgent = msg.senderType === 'support' || msg.senderType === 'admin';
    const swipeableRef = useRef<any>(null);
    const bubbleRef = useRef<View>(null);

    // Render the reply icon that appears when swiping
    const renderLeftActions = (progress: any, dragX: any) => {
        const trans = dragX.interpolate({
            inputRange: [0, 50, 100, 101],
            outputRange: [-20, 0, 0, 1],
        });
        const opacity = dragX.interpolate({
            inputRange: [0, 50, 100],
            outputRange: [0, 1, 1],
        });

        return (
            <View style={{ justifyContent: 'center', alignItems: 'center', width: 60 }}>
                <Animated.View style={{ transform: [{ translateX: trans }], opacity }}>
                    <View style={{
                        width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(37, 99, 235, 0.1)',
                        justifyContent: 'center', alignItems: 'center'
                    }}>
                        <ArrowPathIcon size={20} color="#2563eb" />
                    </View>
                </Animated.View>
            </View>
        );
    };

    if (isSystem) {
        return (
            <View style={mb.systemRow}>
                <View style={mb.systemPill}>
                    <CheckCircleIcon size={12} color="#6b7280" style={{ marginRight: 4 }} />
                    <Text style={mb.systemText}>{msg.message}</Text>
                </View>
            </View>
        );
    }

    return (
        <Swipeable
            ref={swipeableRef}
            renderLeftActions={renderLeftActions}
            friction={1}
            leftThreshold={30}
            overshootLeft={false}
            onSwipeableWillOpen={() => {
                if (swipeableRef.current) {
                    onSwipeOpen?.(swipeableRef.current);
                }
            }}
            // Trigger fast refresh
            onSwipeableOpen={(direction) => {
                if (direction === 'left') {
                    onReplyPress?.(msg);
                    swipeableRef.current?.close(); // Snap back immediately
                }
            }}
        >
            <View style={[mb.row, isAgent ? mb.rowRight : mb.rowLeft, { backgroundColor: BG }]}>
                {!isAgent && (
                    <View style={[mb.avatarTiny, { backgroundColor: '#e8f0fe' }]}>
                        <ChatBubbleLeftRightIcon size={12} color={ACCENT} />
                    </View>
                )}

                <TouchableOpacity
                    ref={bubbleRef}
                    style={[mb.bubble, isAgent ? mb.bubbleSupport : mb.bubbleStudent, highlighted && mb.bubbleHighlighted, selected && { opacity: 0.7, borderWidth: 2, borderColor: ACCENT }]}
                    onLongPress={() => {
                        bubbleRef.current?.measure((x, y, width, height, pageX, pageY) => {
                            onContextMenuOpen?.(msg, pageY, isAgent);
                        });
                    }}
                    delayLongPress={300}
                    activeOpacity={0.8}
                >
                    {msg.replyTo && (
                        <TouchableOpacity
                            style={mb.repliedToContainer}
                            activeOpacity={0.7}
                            onPress={() => onReplyClick?.(msg.replyTo!._id)}
                        >
                            <Text style={[mb.repliedToHeader, isAgent && { color: '#e0e7ff' }]} numberOfLines={1}>
                                Replying to {senderLabel(msg.replyTo.senderType)}
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                                {msg.replyTo.messageType === 'image' && msg.replyTo.fileUrl && (
                                    <Image
                                        source={{ uri: msg.replyTo.fileUrl }}
                                        style={mb.replyThumbnail}
                                        resizeMode="cover"
                                    />
                                )}
                                <Text style={[mb.repliedToText, isAgent && { color: '#e0e7ff' }, { flex: 1 }]} numberOfLines={2}>
                                    {msg.replyTo.message
                                        ? (() => { try { return stripHtml(decryptMessage(msg.replyTo.message)); } catch { return '[Encrypted]'; } })()
                                        : (msg.replyTo.messageType === 'image' ? 'Image' : 'File')}
                                </Text>
                            </View>
                        </TouchableOpacity>
                    )}
                    {msg.messageType === 'image' && msg.fileUrl && (
                        <TouchableOpacity
                            activeOpacity={0.9}
                            onPress={() => onImagePress?.(msg.fileUrl!)}
                            style={mb.imageContainer}
                        >
                            <Image source={{ uri: msg.fileUrl }} style={mb.imageMessage} />
                        </TouchableOpacity>
                    )}
                    {msg.messageType === 'file' && (
                        <View style={mb.filePill}>
                            <ArrowsRightLeftIcon size={14} color={ACCENT} />
                            <Text style={mb.fileName} numberOfLines={1}>{msg.fileName || 'File'}</Text>
                        </View>
                    )}
                    {(msg.messageType === 'text' && msg.message) && (
                        <Text style={[
                            mb.text,
                            isAgent && { color: '#fff' },
                            msg.isBold && { fontWeight: 'bold' },
                            msg.isItalic && { fontStyle: 'italic' }
                        ]}>
                            {stripHtml(msg.message)}
                        </Text>
                    )}
                    <View style={mb.meta}>
                        <Text style={[mb.time, isAgent && { color: 'rgba(255,255,255,0.6)' }]}>
                            {fmtFullTime(msg.createdAt)}
                        </Text>
                        {isAgent && <StatusTicks status={msg.status} />}
                        {msg.isEdited && (
                            <Text style={[mb.edited, isAgent && { color: 'rgba(255,255,255,0.5)' }]}>edited</Text>
                        )}
                    </View>

                    {/* Reactions Display */}
                    {msg.reactions && msg.reactions.length > 0 && (
                        <View style={mb.reactionsContainer}>
                            {Array.from(new Set(msg.reactions.map(r => r.emoji))).map(emoji => (
                                <View key={emoji} style={mb.reactionBadge}>
                                    <Text style={mb.reactionText}>{emoji}</Text>
                                    <Text style={mb.reactionCount}>{msg.reactions!.filter(r => r.emoji === emoji).length}</Text>
                                </View>
                            ))}
                        </View>
                    )}
                </TouchableOpacity>

                {isAgent && (
                    <View style={[mb.avatarTiny, { backgroundColor: logo ? 'transparent' : ACCENT }]}>
                        {logo ? (
                            <Image source={{ uri: logo }} style={mb.logoImage} />
                        ) : (
                            <UserIcon size={12} color="#fff" />
                        )}
                    </View>
                )}
            </View>
        </Swipeable>
    );
});

// ── Typing Dots Animation ──────────────────────────────────────────────────
const TypingDots = ({ color = '#9ca3af', size = 6 }: { color?: string; size?: number }) => {
    const dot1 = useRef(new Animated.Value(0)).current;
    const dot2 = useRef(new Animated.Value(0)).current;
    const dot3 = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const createAnim = (val: Animated.Value, delay: number) => {
            return Animated.loop(
                Animated.sequence([
                    Animated.delay(delay),
                    Animated.timing(val, { toValue: 1, duration: 400, useNativeDriver: true }),
                    Animated.timing(val, { toValue: 0, duration: 400, useNativeDriver: true }),
                ])
            );
        };
        const a1 = createAnim(dot1, 0);
        const a2 = createAnim(dot2, 200);
        const a3 = createAnim(dot3, 400);

        a1.start();
        a2.start();
        a3.start();

        return () => {
            a1.stop();
            a2.stop();
            a3.stop();
        };
    }, []);

    const dotStyle = (val: Animated.Value) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: val.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
        transform: [{
            translateY: val.interpolate({ inputRange: [0, 1], outputRange: [0, -4] })
        }]
    });

    return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: size + 4 }}>
            <Animated.View style={dotStyle(dot1)} />
            <Animated.View style={dotStyle(dot2)} />
            <Animated.View style={dotStyle(dot3)} />
        </View>
    );
};

// ── Info Panel ────────────────────────────────────────────────────────────────
function InfoPanel({ chat }: { chat: ChatEntry }) {
    const meta = chat.metadata;
    const displayName = meta?.name || meta?.email || chat.chatId.slice(-8).toUpperCase();

    const info = [
        meta?.email ? { icon: EnvelopeIcon, label: 'Email', value: meta.email } : null,
        meta?.ip ? { icon: CheckCircleIcon, label: 'IP Address', value: meta.ip } : null,
        meta?.browser ? { icon: HandRaisedIcon, label: 'Browser', value: meta.browser } : null,
        meta?.os ? { icon: HandRaisedIcon, label: 'OS', value: meta.os } : null,
        meta?.device ? { icon: HandRaisedIcon, label: 'Device', value: meta.device } : null,
        meta?.location ? { icon: HandRaisedIcon, label: 'Location', value: meta.location } : null,
        meta?.userAgent ? { icon: InformationCircleIcon, label: 'User Agent', value: meta.userAgent } : null,
    ].filter((item): item is { icon: any; label: string; value: string } => item !== null);

    const sessions = meta?.history || [];

    return (
        <ScrollView style={ip.container} contentContainerStyle={{ paddingBottom: 30 }}>
            {/* Avatar */}
            <View style={ip.avatarCircle}>
                <UserIcon size={32} color={ACCENT} />
            </View>
            <Text style={ip.name}>{displayName}</Text>
            {meta?.email && <Text style={ip.email}>{meta.email}</Text>}

            {/* Contact info */}
            {info.length > 0 && (
                <View style={ip.section}>
                    <Text style={ip.sectionTitle}>Contact Information</Text>
                    {info.map((item, i) => {
                        const Icon = item.icon;
                        return (
                            <View key={i} style={ip.infoRow}>
                                <Icon size={15} color="#9ca3af" style={{ marginRight: 8 }} />
                                <View>
                                    <Text style={ip.infoLabel}>{item.label}</Text>
                                    <Text style={ip.infoValue}>{item.value}</Text>
                                </View>
                            </View>
                        );
                    })}
                </View>
            )}

            {/* Visitor device */}
            {(meta?.browser || meta?.os) && (
                <View style={ip.section}>
                    <Text style={ip.sectionTitle}>Visitor Device</Text>
                    <View style={ip.deviceRow}>
                        <HandRaisedIcon size={15} color="#6b7280" />
                        <Text style={ip.deviceText}>{meta.browser}{meta.os ? ` • ${meta.os}` : ''}</Text>
                    </View>
                </View>
            )}

            {/* Session history */}
            {sessions.length > 0 && (
                <View style={ip.section}>
                    <Text style={ip.sectionTitle}>Session History</Text>
                    {sessions.slice(-5).reverse().map((sess: any, i: number) => (
                        <View key={i} style={[ip.sessionCard, i === 0 && { borderColor: ACCENT, borderWidth: 1 }]}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Text style={ip.sessionLabel}>Session {sessions.length - i}</Text>
                                {i === 0 && (
                                    <View style={ip.newBadge}>
                                        <Text style={ip.newBadgeText}>NEW</Text>
                                    </View>
                                )}
                                <Text style={ip.sessionDate}>
                                    {sess.timestamp ? fmtDate(sess.timestamp) : ''}
                                </Text>
                            </View>
                            {sess.currentUrl && (
                                <Text style={ip.sessionUrl} numberOfLines={1}>{sess.currentUrl}</Text>
                            )}
                            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                                {sess.browser && (
                                    <View style={ip.sessionTag}>
                                        <HandRaisedIcon size={10} color="#6b7280" />
                                        <Text style={ip.sessionTagText}>{sess.browser}</Text>
                                    </View>
                                )}
                                {sess.os && (
                                    <View style={ip.sessionTag}>
                                        <HandRaisedIcon size={10} color="#6b7280" />
                                        <Text style={ip.sessionTagText}>{sess.os}</Text>
                                    </View>
                                )}
                            </View>
                        </View>
                    ))}
                </View>
            )}
        </ScrollView>
    );
}

// ── Quick Reply Modal Styles ───────────────────────────────────────────
const qrm = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    content: { backgroundColor: '#fff', borderRadius: 24, padding: 24, width: '100%', maxWidth: 400 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
    title: { fontSize: 20, fontFamily: 'Geom-Bold', color: '#1e293b' },
    label: { fontSize: 13, fontFamily: 'Geom-Medium', color: '#64748b', marginBottom: 6 },
    input: { backgroundColor: '#f8fafc', borderRadius: 12, padding: 12, fontSize: 15, fontFamily: 'Geom-Regular', color: '#1e293b', borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 16 },
    saveBtn: { backgroundColor: ACCENT, padding: 16, borderRadius: 14, alignItems: 'center', marginTop: 8 },
    saveBtnText: { color: '#fff', fontSize: 16, fontFamily: 'Geom-Bold' },
});

// ═══════════════════════════════════════════════`════════════════════════════════
//  STYLES
// ═══════════════════════════════════════════════════════════════════════════════

const s = StyleSheet.create({
    root: { flex: 1, backgroundColor: BG },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    loadText: { marginTop: 12, color: '#9ca3af', fontFamily: 'Geom-Regular', fontSize: 13 },
    emptyTitle: { marginTop: 14, fontSize: 16, fontFamily: 'Geom-Bold', color: '#374151' },
    emptySubText: { marginTop: 6, fontSize: 12, color: '#9ca3af', fontFamily: 'Geom-Regular', textAlign: 'center', paddingHorizontal: 32 },

    // Ownership Modal
    ownershipModalContent: { backgroundColor: '#fff', borderRadius: 16, width: '85%', maxWidth: 360, maxHeight: '80%', overflow: 'hidden' },
    ownershipModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
    ownershipModalTitle: { fontSize: 14, fontFamily: 'Geom-Bold', color: '#64748b', letterSpacing: 0.5 },
    ownershipModalScroll: { maxHeight: '100%' },
    ownershipModalBody: { padding: 20 },
    ownershipSectionTitle: { fontSize: 12, fontFamily: 'Geom-Bold', color: '#d97706', letterSpacing: 0.5, marginBottom: 8 },
    assigneeCard: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1, gap: 12 },
    avatarPill: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
    avatarPillText: { color: '#fff', fontSize: 16, fontFamily: 'Geom-Bold' },
    assigneeName: { fontSize: 15, fontFamily: 'Geom-Bold', color: '#1e293b' },
    assigneeRole: { fontSize: 11, fontFamily: 'Geom-Medium', color: ACCENT, marginTop: 2, textTransform: 'uppercase' },
    assigneeEmail: { fontSize: 11, fontFamily: 'Geom-Regular', color: '#6b7280', marginTop: 1 },

    // Transfer History section in Modal
    transferHistoryList: { marginTop: 10 },
    transferItem: { flexDirection: 'row', gap: 12, marginBottom: 16 },
    transferTimeline: { alignItems: 'center', width: 20 },
    transferDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: ACCENT, marginTop: 4 },
    transferLine: { width: 2, flex: 1, backgroundColor: '#e5e7eb', marginVertical: 4 },
    transferInfo: { flex: 1, backgroundColor: '#f9fafb', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: '#f3f4f6' },
    transferText: { fontSize: 13, color: '#374151', fontFamily: 'Geom-Regular' },
    transferEmail: { fontSize: 11, color: '#9ca3af', fontFamily: 'Geom-Medium', marginTop: 2 },
    transferTime: { fontSize: 10, color: '#9ca3af', fontFamily: 'Geom-Regular', marginTop: 4, textAlign: 'right' },

    // Top bar (chat list view)
    topBar: {
        flexDirection: 'row', alignItems: 'center',
        paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12,
        borderBottomWidth: 1, borderBottomColor: '#e5e7eb',
        backgroundColor: '#fff',
    },
    backBtn: {
        width: 38, height: 38, borderRadius: 19,
        backgroundColor: '#f0f4ff',
        justifyContent: 'center', alignItems: 'center',
        marginRight: 12,
    },
    topBarInfo: { flex: 1 },
    topBarTitle: { fontSize: 18, fontFamily: 'Geom-ExtraBold', color: DARK_BLUE },
    topBarSub: { fontSize: 11, color: '#9ca3af', fontFamily: 'Geom-Regular', marginTop: 1 },
    totalBadge: {
        backgroundColor: '#ef4444',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 12,
        minWidth: 22,
        alignItems: 'center',
        justifyContent: 'center',
    },
    totalBadgeText: {
        color: '#fff',
        fontSize: 11,
        fontFamily: 'Geom-Bold',
    },

    // Chat header (message view)
    chatHeader: {
        flexDirection: 'row', alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8,
        borderBottomWidth: 1, borderBottomColor: '#f3f4f6',
        backgroundColor: '#fff',
        zIndex: 10,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    headerRight: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    headerUserInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginLeft: 8,
    },
    headerInfoCol: {
        flex: 1,
        justifyContent: 'center',
    },
    chatHeaderAvatar: {
        width: 32, height: 32, borderRadius: 16,
        backgroundColor: ACCENT,
        justifyContent: 'center', alignItems: 'center',
    },
    chatHeaderName: { fontSize: 13, fontFamily: 'Geom-Bold', color: DARK_BLUE },
    badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
    statusBadge: {
        paddingHorizontal: 6, paddingVertical: 1,
        borderRadius: 4,
        flexDirection: 'row', alignItems: 'center', gap: 3,
    },
    statusBadgeText: { fontSize: 9, fontFamily: 'Geom-Bold', color: '#fff', textTransform: 'uppercase' },
    assignmentPill: {
        paddingHorizontal: 6, paddingVertical: 1,
        borderRadius: 10,
        backgroundColor: '#f3f4f6',
        flexDirection: 'row', alignItems: 'center', gap: 3,
        borderWidth: 1, borderColor: '#e5e7eb',
    },
    assignmentPillText: { fontSize: 9, fontFamily: 'Geom-Medium', color: '#6b7280' },
    chatHeaderStatus: { fontSize: 10, color: '#9ca3af', fontFamily: 'Geom-Regular' },
    statusDot: { width: 6, height: 6, borderRadius: 3 },
    iconBtn2: {
        width: 36, height: 36, borderRadius: 18,
        justifyContent: 'center', alignItems: 'center',
        marginLeft: 6,
    },
    resolveBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 4,
        backgroundColor: '#f0fdf4', borderRadius: 20,
        paddingHorizontal: 12, paddingVertical: 7,
        borderWidth: 1, borderColor: '#bbf7d0',
        marginLeft: 6,
    },
    resolveTxt: { fontSize: 11, fontFamily: 'Geom-SemiBold', color: '#16a34a' },

    // Image Preview
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.9)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalClose: {
        position: 'absolute',
        top: Platform.OS === 'ios' ? 60 : 40,
        right: 20,
        zIndex: 10,
        padding: 5,
    },
    fullImage: {
        width: '100%',
        height: '80%',
    },

    // Quick Replies
    quickRepliesContainer: {
        backgroundColor: '#fff',
        borderTopWidth: 1,
        borderTopColor: '#f3f4f6',
        paddingVertical: 10,
    },
    quickRepliesScroll: {
        paddingHorizontal: 14,
        gap: 10,
        flexDirection: 'row',
        alignItems: 'center',
    },
    quickReplyWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    quickReplyPill: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        backgroundColor: '#f3f4f6',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#e5e7eb',
    },
    quickReplyTitle: {
        fontSize: 13,
        fontFamily: 'Geom-Medium',
        color: '#4b5563',
    },
    qrDeleteBtn: {
        marginLeft: -10,
        marginTop: -15,
        backgroundColor: '#fff',
        borderRadius: 10,
    },

    // Input Tools
    toolsToolbar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 12,
        backgroundColor: '#fff',
        borderTopWidth: 1,
        borderTopColor: '#f3f4f6',
        gap: 25,
    },
    toolItem: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    toolToggleBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
    },

    // Input bar
    inputBar: {
        flexDirection: 'row', alignItems: 'flex-end',
        paddingHorizontal: 12, paddingVertical: 8,
        borderTopWidth: 1, borderTopColor: '#e5e7eb',
        backgroundColor: '#fff',
        gap: 8,
    },
    input: {
        flex: 1,
        backgroundColor: '#f3f4f6',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: Platform.OS === 'ios' ? 10 : 8,
        fontSize: 13,
        fontFamily: 'Geom-Regular',
        color: '#111827',
        maxHeight: 100,
    },
    sendBtn: {
        width: 40, height: 40, borderRadius: 20,
        backgroundColor: ACCENT,
        justifyContent: 'center', alignItems: 'center',
    },
    typingWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 8,
        gap: 10,
    },
    typingBubble: {
        backgroundColor: '#f3f4f6',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 18,
        borderBottomLeftRadius: 4,
        alignSelf: 'flex-start',
    },
    typingLabel: {
        fontSize: 11,
        color: '#9ca3af',
        fontFamily: 'Geom-Regular',
        fontStyle: 'italic',
    },

    // Search & Filter
    searchRow: {
        backgroundColor: '#fff',
        paddingHorizontal: 14,
        paddingBottom: 10,
    },

    // Replying To Preview
    replyingToPreviewContainer: {
        backgroundColor: '#fff',
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 4,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    replyingToHeader: {
        fontSize: 12,
        fontWeight: 'bold',
        color: ACCENT,
        marginBottom: 2,
    },
    replyingToText: {
        fontSize: 13,
        color: '#6b7280',
    },
    replyPreviewThumbnail: {
        width: 30,
        height: 30,
        borderRadius: 4,
        marginRight: 8,
        backgroundColor: '#f3f4f6',
    },
    removeReplyingToBtn: {
        padding: 4,
    },

    // Attached Image Preview
    attachedImagePreviewContainer: {
        backgroundColor: '#fff',
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 4,
    },
    attachedImagePreview: {
        width: 80,
        height: 80,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#e5e7eb',
    },
    removeAttachedImageBtn: {
        position: 'absolute',
        top: 6,
        left: 85,
        backgroundColor: '#fff',
        borderRadius: 12,
    },
    searchInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f3f4f6',
        borderRadius: 12,
        paddingHorizontal: 12,
        height: 40,
    },
    searchInput: {
        flex: 1,
        fontSize: 14,
        fontFamily: 'Geom-Regular',
        color: '#111827',
        marginLeft: 8,
    },
    filterScroll: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        gap: 8,
    },
    filterPill: {
        backgroundColor: '#f3f4f6',
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#e5e7eb',
    },
    filterPillActive: {
        backgroundColor: ACCENT,
        borderColor: ACCENT,
    },
    filterPillText: {
        fontSize: 12,
        fontFamily: 'Geom-Medium',
        color: '#6b7280',
    },
    filterPillTextActive: {
        color: '#fff',
    },
    reactionModalDimmer: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
    },
    reactionMenuPill: {
        position: 'absolute',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1f2937', // Dark pill background
        borderRadius: 30,
        paddingHorizontal: 4,
        paddingVertical: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 10,
        gap: 0,
    },
    reactionEmojiBtn: {
        paddingVertical: 4,
        paddingHorizontal: 6,
        justifyContent: 'center',
        alignItems: 'center',
    },
    reactionEmojiText: {
        fontSize: 26,
    },
});

// Chat list rows
const cl = StyleSheet.create({
    separator: {
        height: 1,
        backgroundColor: '#f3f4f6',
        marginLeft: 60,           // aligns under the text, not the avatar
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 4,
        paddingHorizontal: 16,
        backgroundColor: '#fff',
    },
    avatar: {
        width: 36, height: 36, borderRadius: 18,
        justifyContent: 'center', alignItems: 'center',
        marginRight: 2,
    },
    activeDot: {
        position: 'absolute',
        bottom: 2, right: 2,
        width: 12, height: 12,
        borderRadius: 6,
        backgroundColor: '#22c55e',
        borderWidth: 2, borderColor: '#fff',
    },
    textCol: {
        flex: 1,
        marginLeft: 12,
        justifyContent: 'center',
    },
    name: {
        fontSize: 14, fontFamily: 'Geom-Bold', color: '#111827',
    },
    preview: {
        fontSize: 12, fontFamily: 'Geom-Regular', color: '#9ca3af',
        flex: 1,
    },
    rightCol: {
        alignItems: 'flex-end',
        justifyContent: 'center',
        marginLeft: 10,
        gap: 4,
    },
    time: {
        fontSize: 11, color: '#9ca3af', fontFamily: 'Geom-Regular',
    },
    badge: {
        borderRadius: 10, minWidth: 20, height: 20,
        justifyContent: 'center', alignItems: 'center',
        paddingHorizontal: 6,
        backgroundColor: '#3b82f6', // Bright Blue
        shadowColor: '#3b82f6',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 3,
        elevation: 3,
    },
    badgeText: {
        fontSize: 10, color: '#fff', fontFamily: 'Geom-Bold',
    },
});

// Message bubbles
const mb = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 10 },
    rowLeft: { justifyContent: 'flex-start' },
    rowRight: { justifyContent: 'flex-end' },

    avatarTiny: {
        width: 24, height: 24, borderRadius: 12,
        backgroundColor: '#d1d5db',
        justifyContent: 'center', alignItems: 'center',
        marginHorizontal: 5,
    },

    bubble: { maxWidth: '72%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
    bubbleStudent: { backgroundColor: '#f3f4f6', borderBottomLeftRadius: 4 },
    bubbleSupport: { backgroundColor: ACCENT, borderBottomRightRadius: 4 },

    text: { fontSize: 13, color: '#111827', fontFamily: 'Geom-Regular', lineHeight: 19 },
    repliedToContainer: {
        backgroundColor: 'rgba(0,0,0,0.05)',
        borderRadius: 6,
        padding: 8,
        marginBottom: 6,
        borderLeftWidth: 3,
        borderLeftColor: 'rgba(0,0,0,0.2)',
    },
    repliedToHeader: {
        fontSize: 11,
        fontWeight: 'bold',
        color: '#4b5563',
        marginBottom: 2,
    },
    repliedToText: {
        fontSize: 12,
        color: '#6b7280',
    },
    replyThumbnail: {
        width: 34,
        height: 34,
        borderRadius: 4,
        marginRight: 8,
        backgroundColor: '#f1f5f9',
    },

    meta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
    time: { fontSize: 10, color: '#9ca3af', fontFamily: 'Geom-Regular' },
    edited: { fontSize: 9, color: '#c4c4c4', fontFamily: 'Geom-Regular' },

    filePill: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        backgroundColor: '#eff6ff', borderRadius: 8,
        paddingHorizontal: 10, paddingVertical: 6, marginBottom: 4,
    },
    fileName: { fontSize: 12, color: ACCENT, fontFamily: 'Geom-SemiBold', flex: 1 },
    logoImage: { width: 22, height: 22, borderRadius: 11, resizeMode: 'contain' },

    imageContainer: {
        width: 200,
        height: 200,
        borderRadius: 12,
        overflow: 'hidden',
        marginBottom: 4,
        backgroundColor: '#f1f5f9',
    },
    imageMessage: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },

    dateSeparator: {
        alignItems: 'center',
        marginVertical: 16,
    },
    datePill: {
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 12,
    },
    dateText: {
        fontSize: 10,
        fontFamily: 'Geom-Bold',
        color: '#64748b',
        letterSpacing: 0.5,
    },

    systemRow: { alignItems: 'center', marginVertical: 10 },
    systemPill: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: '#f9fafb', borderRadius: 20,
        paddingHorizontal: 14, paddingVertical: 5,
        borderWidth: 1, borderColor: '#e5e7eb',
    },
    systemText: { fontSize: 11, color: '#6b7280', fontFamily: 'Geom-Regular' },

    bubbleHighlighted: {
        backgroundColor: 'rgba(37, 99, 235, 0.25)', // Special Highlight Color
    },
    reactionsContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 4,
        marginTop: 6,
    },
    reactionBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.9)',
        borderRadius: 12,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.05)',
    },
    reactionText: {
        fontSize: 12,
        marginRight: 2,
    },
    reactionCount: {
        fontSize: 10,
        color: '#64748b',
        fontFamily: 'Geom-SemiBold',
    },
});

// Info panel
const ip = StyleSheet.create({
    container: {
        width: 260,
        borderLeftWidth: 1, borderLeftColor: '#e5e7eb',
        backgroundColor: '#fff',
        paddingHorizontal: 16, paddingTop: 20,
    },
    avatarCircle: {
        width: 64, height: 64, borderRadius: 32,
        backgroundColor: '#eff6ff',
        justifyContent: 'center', alignItems: 'center',
        alignSelf: 'center',
    },
    name: { textAlign: 'center', fontSize: 16, fontFamily: 'Geom-Bold', color: DARK_BLUE, marginTop: 10 },
    email: { textAlign: 'center', fontSize: 11, color: '#9ca3af', fontFamily: 'Geom-Regular', marginTop: 2 },

    section: { marginTop: 20 },
    sectionTitle: { fontSize: 12, fontFamily: 'Geom-Bold', color: '#374151', marginBottom: 8 },

    infoRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
    infoLabel: { fontSize: 10, color: '#9ca3af', fontFamily: 'Geom-Regular' },
    infoValue: { fontSize: 12, color: '#111827', fontFamily: 'Geom-SemiBold' },

    deviceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    deviceText: { fontSize: 12, color: '#374151', fontFamily: 'Geom-Regular' },

    sessionCard: {
        backgroundColor: '#f9fafb', borderRadius: 12,
        padding: 10, marginBottom: 8,
        borderWidth: 1, borderColor: '#e5e7eb',
    },
    sessionLabel: { fontSize: 11, fontFamily: 'Geom-Bold', color: ACCENT },
    newBadge: { backgroundColor: '#22c55e', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
    newBadgeText: { fontSize: 8, color: '#fff', fontFamily: 'Geom-Bold' },
    sessionDate: { fontSize: 10, color: '#9ca3af', fontFamily: 'Geom-Regular' },
    sessionUrl: { fontSize: 10, color: ACCENT, fontFamily: 'Geom-Regular', marginTop: 4 },
    sessionTag: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#e5e7eb', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
    sessionTagText: { fontSize: 9, color: '#6b7280', fontFamily: 'Geom-Regular' },
});

// Action Menu Styles (Dropdown)
const menu = StyleSheet.create({
    dropdownContainer: {
        position: 'absolute',
        top: 100, // Roughly under the header
        right: 16,
        zIndex: 1000,
    },
    dropdown: {
        backgroundColor: '#fff',
        borderRadius: 12,
        width: 140,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 8,
        elevation: 8,
        borderWidth: 1,
        borderColor: '#f3f4f6',
        overflow: 'hidden',
    },
    item: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#f3f4f6',
        gap: 10,
    },
    itemText: {
        fontSize: 14,
        fontFamily: 'Geom-SemiBold',
        color: DARK_BLUE,
    },
});

// Context menu (bottom sheet) styles
const ctxm = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 14,
        gap: 16,
    },
    iconBox: {
        width: 40,
        height: 40,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    label: {
        fontSize: 15,
        fontFamily: 'Geom-Medium',
        color: '#1e293b',
    },
});
