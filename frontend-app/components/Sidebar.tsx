
import React, { useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Animated,
  TouchableWithoutFeedback,
  ScrollView,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');
const SIDEBAR_WIDTH = width * 0.75;

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  user: any;
  handleLogout: () => void;
  products: any[];
  activeTab: string;
  onSelectProduct: (projectId: string) => void;
  onSelectHome: () => void;
  onSelectProfile: () => void;
  unreadCounts: Record<string, number>;
}

export default function Sidebar({
  isOpen,
  onClose,
  user,
  handleLogout,
  products,
  activeTab,
  onSelectProduct,
  onSelectHome,
  onSelectProfile,
  unreadCounts,
}: SidebarProps) {
  const slideAnim = React.useRef(new Animated.Value(-SIDEBAR_WIDTH)).current;
  const fadeAnim = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: isOpen ? 0 : -SIDEBAR_WIDTH,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: isOpen ? 1 : 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={isOpen ? 'auto' : 'none'}>
      {/* Backdrop */}
      <TouchableWithoutFeedback onPress={onClose}>
        <Animated.View
          style={[
            styles.backdrop,
            {
              opacity: fadeAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 0.5],
              }),
            },
          ]}
        />
      </TouchableWithoutFeedback>

      {/* Sidebar Content */}
      <Animated.View
        style={[
          styles.sidebar,
          {
            transform: [{ translateX: slideAnim }],
          },
        ]}
      >
        <SafeAreaView style={{ flex: 1 }}>
          <View style={styles.header}>
            <View style={styles.userSection}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {user?.username?.[0]?.toUpperCase() || 'S'}
                </Text>
              </View>
              <View>
                <Text style={styles.username} numberOfLines={1}>
                  {user?.username || 'Support User'}
                </Text>
                <Text style={styles.userRole}>Support Panel</Text>
              </View>
            </View>
          </View>

          <ScrollView style={styles.scroll}>
            <Text style={styles.sectionTitle}>Main</Text>

            <TouchableOpacity
              style={[styles.navItem, activeTab === 'home' && styles.navItemActive]}
              onPress={() => {
                onSelectHome();
                onClose();
              }}
            >
              <Ionicons
                name={activeTab === 'home' ? 'grid' : 'grid-outline'}
                size={22}
                color={activeTab === 'home' ? '#6366f1' : '#64748b'}
              />
              <Text style={[styles.navText, activeTab === 'home' && styles.navTextActive]}>
                Dashboard
              </Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>Products</Text>
            {products.map((p) => {
              const projectId = p.project.projectId;
              const isActive = activeTab === `product_${projectId}`;
              const unread = unreadCounts[`product_${projectId}`] || 0;

              return (
                <TouchableOpacity
                  key={projectId}
                  style={[styles.navItem, isActive && styles.navItemActive]}
                  onPress={() => {
                    onSelectProduct(projectId);
                    onClose();
                  }}
                >
                  <View style={styles.productIconContainer}>
                    {p.project.logoUrl ? (
                      <Image source={{ uri: p.project.logoUrl }} style={styles.productLogo} />
                    ) : (
                      <Ionicons
                        name={isActive ? 'chatbubble' : 'chatbubble-outline'}
                        size={22}
                        color={isActive ? '#6366f1' : '#64748b'}
                      />
                    )}
                  </View>
                  <Text style={[styles.navText, isActive && styles.navTextActive]} numberOfLines={1}>
                    {p.project.projectName}
                  </Text>
                  {unread > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{unread}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>Account</Text>
            <TouchableOpacity
              style={[styles.navItem, activeTab === 'profile' && styles.navItemActive]}
              onPress={() => {
                onSelectProfile();
                onClose();
              }}
            >
              <Ionicons
                name={activeTab === 'profile' ? 'person-circle' : 'person-circle-outline'}
                size={22}
                color={activeTab === 'profile' ? '#6366f1' : '#64748b'}
              />
              <Text style={[styles.navText, activeTab === 'profile' && styles.navTextActive]}>
                Profile
              </Text>
            </TouchableOpacity>
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
              <Ionicons name="log-out-outline" size={20} color="#ef4444" />
              <Text style={styles.logoutText}>Logout</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
  },
  sidebar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: SIDEBAR_WIDTH,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  header: {
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  userSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#f3f4ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#6366f1',
    fontSize: 20,
    fontFamily: 'Geom-Bold',
  },
  username: {
    fontSize: 16,
    fontFamily: 'Geom-Bold',
    color: '#1e293b',
    width: SIDEBAR_WIDTH - 120,
  },
  userRole: {
    fontSize: 12,
    color: '#94a3b8',
    fontFamily: 'Geom-Medium',
  },
  scroll: {
    flex: 1,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 11,
    fontFamily: 'Geom-Bold',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginTop: 24,
    marginBottom: 8,
    marginLeft: 12,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    gap: 12,
    marginBottom: 4,
    width: '100%',
  },
  navItemActive: {
    backgroundColor: '#f3f4ff',
  },
  navText: {
    fontSize: 15,
    fontFamily: 'Geom-SemiBold',
    color: '#64748b',
    flex: 1,
  },
  navTextActive: {
    color: '#6366f1',
  },
  productIconContainer: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productLogo: {
    width: 24,
    height: 24,
    borderRadius: 6,
  },
  badge: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  badgeText: {
    color: '#fff',
    fontSize: 9,
    fontFamily: 'Geom-Bold',
    includeFontPadding: false,
    textAlign: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginTop: 16,
  },
  footer: {
    padding: 24,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: '#fff1f2',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ffe4e6',
  },
  logoutText: {
    color: '#ef4444',
    fontFamily: 'Geom-Bold',
    fontSize: 15,
  },
});
