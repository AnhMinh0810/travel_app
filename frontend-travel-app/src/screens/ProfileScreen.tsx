import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Modal,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../context/AuthContext';
import { GalleryItem, tripsApi, UserStats } from '../services/trips.api';

const { width } = Dimensions.get('window');
const PHOTO_SIZE = (width - 48 - 16) / 3;

interface Props {
  navigation: any;
}

export default function ProfileScreen({ navigation }: Props) {
  const { user, logout, isAuthLoading, updateUserProfile } = useAuth();

  const [stats, setStats] = useState<UserStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Tab dưới trang hồ sơ: MY_TRIPS | GALLERY | BOOKMARKS (Mục 6.2)
  const [profileTab, setProfileTab] = useState<'MY_TRIPS' | 'GALLERY' | 'BOOKMARKS'>('MY_TRIPS');

  // Modal xem ảnh phóng to
  const [selectedPhoto, setSelectedPhoto] = useState<GalleryItem | null>(null);

  // Modal chỉnh sửa hồ sơ (Tên, Tiểu sử Bio, Liên hệ Phone)
  const [isEditNameModal, setIsEditNameModal] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newBio, setNewBio] = useState<string>('');
  const [newPhone, setNewPhone] = useState<string>('');
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);

  // Tải thống kê người dùng
  const loadStats = useCallback(async () => {
    try {
      const data = await tripsApi.getUserStats();
      setStats(data);
    } catch {
      // Fallback nếu có lỗi mạng
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const onRefresh = () => {
    setIsRefreshing(true);
    loadStats();
  };

  // Đổi avatar bằng ImagePicker
  const handlePickAvatar = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const localUri = result.assets[0].uri;
        setIsSavingProfile(true);
        try {
          const updated = await tripsApi.updateProfile({ avatarUrl: localUri });
          updateUserProfile({ avatarUrl: updated.avatarUrl || localUri });
          Alert.alert('Thành công', 'Đã cập nhật ảnh đại diện mới.');
        } catch {
          // Lưu local state nếu backend chưa persist file binary
          updateUserProfile({ avatarUrl: localUri });
          Alert.alert('Thành công', 'Đã lưu ảnh đại diện trên thiết bị.');
        } finally {
          setIsSavingProfile(false);
        }
      }
    } catch {
      Alert.alert('Lỗi', 'Không thể chọn ảnh từ thư viện.');
    }
  };

  // Lưu đổi họ tên, tiểu sử (bio) & thông tin liên hệ (Mục 6.1)
  const handleSaveName = async () => {
    if (!newName.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập họ và tên.');
      return;
    }

    setIsSavingProfile(true);
    try {
      const [updated] = await Promise.all([
        tripsApi.updateProfile({ fullName: newName.trim() }),
        tripsApi.updateExtendedProfile({
          bio: newBio.trim(),
          phone: newPhone.trim(),
        }),
      ]);
      updateUserProfile({ fullName: updated.fullName });
      await loadStats();
      setIsEditNameModal(false);
      Alert.alert('Thành công', 'Đã cập nhật thông tin hồ sơ cá nhân.');
    } catch (err: any) {
      Alert.alert('Lỗi', err.response?.data?.message || 'Không thể cập nhật hồ sơ.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Xác nhận đăng xuất
  const handleLogoutPress = () => {
    Alert.alert(
      'Đăng xuất',
      'Bạn có chắc chắn muốn đăng xuất khỏi tài khoản không?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Đăng xuất',
          style: 'destructive',
          onPress: async () => {
            await logout();
          },
        },
      ],
    );
  };

  const avatarLetter = user?.fullName
    ? user.fullName.charAt(0).toUpperCase()
    : user?.email?.charAt(0).toUpperCase() ?? 'U';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />

      {/* ── 1. Top Bar ── */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialIcons name="arrow-back-ios" size={18} color="#0f172a" style={{ marginLeft: 6 }} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Hồ sơ cá nhân</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} colors={['#2563eb']} />}
      >
        {/* ── 2. Card Thông tin người dùng (User Identity Card) ── */}
        <View style={styles.userCard}>
          <View style={styles.avatarWrapper}>
            {user?.avatarUrl ? (
              <Image source={{ uri: user.avatarUrl }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarPlaceholderText}>{avatarLetter}</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.avatarEditBtn}
              onPress={handlePickAvatar}
              disabled={isSavingProfile}
            >
              <MaterialIcons name="camera-alt" size={16} color="#ffffff" />
            </TouchableOpacity>
          </View>

          <View style={styles.userNameRow}>
            <Text style={styles.userNameText}>{user?.fullName || 'Người dùng'}</Text>
            <TouchableOpacity
              style={styles.editNameBtn}
              onPress={() => {
                setNewName(user?.fullName || '');
                setNewBio(stats?.bio || '');
                setNewPhone(stats?.phone || '');
                setIsEditNameModal(true);
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialIcons name="edit" size={15} color="#2563eb" />
            </TouchableOpacity>
          </View>

          <Text style={styles.userEmailText}>{user?.email}</Text>

          {stats?.bio ? (
            <Text style={{ fontSize: 12, color: '#475569', textAlign: 'center', marginTop: 6, fontStyle: 'italic' }}>
              "{stats.bio}"
            </Text>
          ) : null}

          {stats?.phone ? (
            <Text style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
              📞 Liên hệ: {stats.phone}
            </Text>
          ) : null}

          {/* Mục 6.2: Số lượng Người theo dõi (Followers) & Đang theo dõi (Following) */}
          <View style={{ flexDirection: 'row', gap: 20, marginTop: 10, marginBottom: 6 }}>
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: '#0f172a' }}>
                {stats?.followersCount ?? 0}
              </Text>
              <Text style={{ fontSize: 11, color: '#64748b' }}>Người theo dõi</Text>
            </View>
            <View style={{ width: 1, backgroundColor: '#e2e8f0' }} />
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: '#0f172a' }}>
                {stats?.followingCount ?? 0}
              </Text>
              <Text style={{ fontSize: 11, color: '#64748b' }}>Đang theo dõi</Text>
            </View>
            <View style={{ width: 1, backgroundColor: '#e2e8f0' }} />
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: '#2563eb' }}>
                {stats?.totalProvinces ?? 0}
              </Text>
              <Text style={{ fontSize: 11, color: '#64748b' }}>Tỉnh/Thành đã đến</Text>
            </View>
          </View>

          <View style={styles.badgeRow}>
            <View style={styles.verifiedBadge}>
              <MaterialIcons name="verified" size={13} color="#16a34a" />
              <Text style={styles.verifiedBadgeText}>Đã xác thực</Text>
            </View>

            <View style={styles.providerBadge}>
              <MaterialIcons name="email" size={13} color="#475569" />
              <Text style={styles.providerBadgeText}>Tài khoản Email</Text>
            </View>
          </View>
        </View>

        {/* ── 3. Thống kê hành trình & Bản đồ Check-in cá nhân (Mục 6.2) ── */}
        <View style={styles.sectionHeader}>
          <MaterialIcons name="insights" size={20} color="#2563eb" />
          <Text style={styles.sectionTitle}>Thống kê hành trình du lịch</Text>
        </View>

        {isLoading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="small" color="#2563eb" />
            <Text style={styles.loadingText}>Đang tổng hợp dữ liệu chuyến đi...</Text>
          </View>
        ) : (
          <>
            <View style={styles.statsGrid}>
              <View style={[styles.statCard, { borderLeftColor: '#2563eb' }]}>
                <View style={[styles.statIconBox, { backgroundColor: '#eff6ff' }]}>
                  <MaterialIcons name="flight-takeoff" size={22} color="#2563eb" />
                </View>
                <Text style={styles.statNumber}>{stats?.totalTrips ?? 0}</Text>
                <Text style={styles.statLabel}>Chuyến đi đã tạo</Text>
              </View>

              <View style={[styles.statCard, { borderLeftColor: '#0891b2' }]}>
                <View style={[styles.statIconBox, { backgroundColor: '#ecfeff' }]}>
                  <MaterialIcons name="map" size={22} color="#0891b2" />
                </View>
                <Text style={styles.statNumber}>{stats?.totalProvinces ?? 0}</Text>
                <Text style={styles.statLabel}>Tỉnh/Thành đã check-in</Text>
              </View>

              <View style={[styles.statCard, { borderLeftColor: '#f59e0b' }]}>
                <View style={[styles.statIconBox, { backgroundColor: '#fffbeb' }]}>
                  <MaterialIcons name="place" size={22} color="#f59e0b" />
                </View>
                <Text style={styles.statNumber}>{stats?.totalDestinations ?? 0}</Text>
                <Text style={styles.statLabel}>Địa điểm khám phá</Text>
              </View>

              <View style={[styles.statCard, { borderLeftColor: '#10b981' }]}>
                <View style={[styles.statIconBox, { backgroundColor: '#f0fdf4' }]}>
                  <MaterialIcons name="check-circle" size={22} color="#10b981" />
                </View>
                <Text style={styles.statNumber}>{stats?.totalCheckIns ?? 0}</Text>
                <Text style={styles.statLabel}>Lượt Check-in thực tế</Text>
              </View>
            </View>

            {/* Bản đồ độ phủ hành trình cá nhân (Tô màu đậm nhạt theo số lần Check-in thực tế - Mục 6.2) */}
            <View
              style={{
                backgroundColor: '#ffffff',
                borderRadius: 16,
                padding: 14,
                marginTop: 14,
                borderWidth: 1,
                borderColor: '#e2e8f0',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <MaterialIcons name="public" size={18} color="#2563eb" />
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>
                  Bản đồ Check-in Hành trình Cá nhân (Việt Nam)
                </Text>
              </View>
              <Text style={{ fontSize: 11, color: '#64748b', marginBottom: 10 }}>
                Chỉ thống kê và tô màu đậm nhạt các tỉnh/thành phố bạn đã Check-in thực tế:
              </Text>

              {!stats?.visitedProvinces || stats.visitedProvinces.length === 0 ? (
                <Text style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic' }}>
                  Chưa có tỉnh/thành nào được ghi nhận Check-in thực tế.
                </Text>
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {stats.visitedProvinces.map((vp, idx) => {
                    const bg =
                      vp.checkInCount >= 3
                        ? '#1d4ed8'
                        : vp.checkInCount === 2
                          ? '#3b82f6'
                          : '#93c5fd';
                    const textColor = vp.checkInCount >= 2 ? '#ffffff' : '#1e3a8a';
                    return (
                      <View
                        key={idx}
                        style={{
                          backgroundColor: bg,
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderRadius: 10,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <MaterialIcons name="place" size={13} color={textColor} />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: textColor }}>
                          {vp.province} ({vp.checkInCount} lần)
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </>
        )}

        {/* ── 4. Ba Tab Hồ sơ: Lịch trình của tôi | Kho ảnh trải nghiệm | Đã lưu (Mục 6.2) ── */}
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: '#e2e8f0',
            borderRadius: 10,
            padding: 3,
            marginTop: 20,
            marginBottom: 14,
          }}
        >
          {[
            { key: 'MY_TRIPS' as const, label: `Lịch trình (${stats?.trips?.length ?? 0})` },
            { key: 'GALLERY' as const, label: `Kho ảnh (${stats?.gallery?.length ?? 0})` },
            { key: 'BOOKMARKS' as const, label: `Đã lưu (${stats?.bookmarks?.length ?? 0})` },
          ].map((t) => {
            const active = profileTab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 8,
                  backgroundColor: active ? '#ffffff' : 'transparent',
                  alignItems: 'center',
                }}
                onPress={() => setProfileTab(t.key)}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: active ? '700' : '600',
                    color: active ? '#2563eb' : '#64748b',
                  }}
                >
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {profileTab === 'MY_TRIPS' && (
          <View>
            {(!stats?.trips || stats.trips.length === 0) ? (
              <View style={styles.emptyGalleryBox}>
                <Text style={styles.emptyGalleryTitle}>Chưa có chuyến đi nào</Text>
              </View>
            ) : (
              stats.trips.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={{
                    backgroundColor: '#ffffff',
                    padding: 12,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#e2e8f0',
                    marginBottom: 8,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                  onPress={() => navigation.navigate('TripDetail', { tripId: t.id, mode: 'manage' })}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: '#0f172a' }}>{t.title}</Text>
                    <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      {t.dayCount} ngày • {t.travelStyle || 'Nghỉ dưỡng'} •{' '}
                      {t.privacy === 'PRIVATE' ? 'Riêng tư' : t.privacy === 'FRIENDS' ? 'Bạn bè' : 'Công khai'}
                    </Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color="#2563eb" />
                </TouchableOpacity>
              ))
            )}
          </View>
        )}

        {profileTab === 'GALLERY' && (
          <>
            {!stats?.gallery || stats.gallery.length === 0 ? (
              <View style={styles.emptyGalleryBox}>
                <MaterialIcons name="collections" size={42} color="#94a3b8" style={{ marginBottom: 8 }} />
                <Text style={styles.emptyGalleryTitle}>Chưa có ảnh trải nghiệm nào</Text>
                <Text style={styles.emptyGallerySub}>
                  Khi đi du lịch, bấm vào "Nhật ký" tại từng địa điểm để lưu lại những khoảnh khắc đáng nhớ của bạn.
                </Text>
              </View>
            ) : (
              <View style={styles.galleryGrid}>
                {stats.gallery.map((photo) => (
                  <TouchableOpacity
                    key={photo.id}
                    style={styles.photoItem}
                    onPress={() => setSelectedPhoto(photo)}
                    activeOpacity={0.85}
                  >
                    <Image source={{ uri: photo.url }} style={styles.photoImg} resizeMode="cover" />
                    <View style={styles.photoOverlayBadge}>
                      <Text style={styles.photoOverlayText} numberOfLines={1}>
                        {photo.activityName}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </>
        )}

        {profileTab === 'BOOKMARKS' && (
          <View>
            {(!stats?.bookmarks || stats.bookmarks.length === 0) ? (
              <View style={styles.emptyGalleryBox}>
                <MaterialIcons name="bookmark-border" size={38} color="#94a3b8" style={{ marginBottom: 6 }} />
                <Text style={styles.emptyGalleryTitle}>Chưa có lịch trình nào được lưu</Text>
                <Text style={styles.emptyGallerySub}>
                  Hãy sang tab "Khám phá & Bảng tin" ở Trang chủ để lưu các lịch trình hay vào bộ sưu tập cá nhân.
                </Text>
              </View>
            ) : (
              stats.bookmarks.map((bm) => (
                <TouchableOpacity
                  key={bm.id}
                  style={{
                    backgroundColor: '#ffffff',
                    padding: 12,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#e2e8f0',
                    marginBottom: 8,
                  }}
                  onPress={() =>
                    bm.trip?.id && navigation.navigate('TripDetail', { tripId: bm.trip.id, mode: 'manage' })
                  }
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View
                      style={{
                        backgroundColor: '#eff6ff',
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 6,
                      }}
                    >
                      <Text style={{ fontSize: 10, fontWeight: '700', color: '#2563eb' }}>
                        📁 Bộ sưu tập: {bm.collection_name}
                      </Text>
                    </View>
                    <MaterialIcons name="chevron-right" size={18} color="#2563eb" />
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#0f172a', marginTop: 6 }}>
                    {bm.trip?.title || 'Lịch trình đã lưu'}
                  </Text>
                  <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                    {bm.trip?.day_count || 1} ngày
                  </Text>
                </TouchableOpacity>
              ))
            )}
          </View>
        )}

        {/* ── 5. Nút Đăng xuất an toàn ── */}
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={handleLogoutPress}
          disabled={isAuthLoading}
          activeOpacity={0.85}
        >
          {isAuthLoading ? (
            <ActivityIndicator color="#ef4444" />
          ) : (
            <View style={styles.logoutInner}>
              <MaterialIcons name="logout" size={18} color="#ef4444" style={{ marginRight: 8 }} />
              <Text style={styles.logoutText}>Đăng xuất khỏi tài khoản</Text>
            </View>
          )}
        </TouchableOpacity>
      </ScrollView>

      {/* ── MODAL XEM ẢNH CHI TIẾT ── */}
      <Modal visible={!!selectedPhoto} transparent animationType="fade">
        <View style={styles.photoModalBackdrop}>
          <View style={styles.photoModalContent}>
            <TouchableOpacity
              style={styles.closePhotoBtn}
              onPress={() => setSelectedPhoto(null)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <MaterialIcons name="close" size={24} color="#ffffff" />
            </TouchableOpacity>

            {selectedPhoto && (
              <>
                <Image source={{ uri: selectedPhoto.url }} style={styles.photoModalImg} resizeMode="contain" />
                <View style={styles.photoModalInfoBox}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <MaterialIcons name="place" size={16} color="#38bdf8" />
                    <Text style={styles.photoModalDestName}>{selectedPhoto.activityName}</Text>
                  </View>
                  <Text style={styles.photoModalTripTitle}>Chuyến đi: {selectedPhoto.tripTitle}</Text>
                  <Text style={styles.photoModalDate}>Thời gian: {selectedPhoto.date}</Text>
                  {selectedPhoto.content ? (
                    <Text style={styles.photoModalCaption} numberOfLines={3}>
                      "{selectedPhoto.content}"
                    </Text>
                  ) : null}
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* ── MODAL CHỈNH SỬA HỒ SƠ CÁ NHÂN (Mục 6.1) ── */}
      <Modal visible={isEditNameModal} transparent animationType="slide">
        <View style={styles.editNameBackdrop}>
          <View style={styles.editNameModalCard}>
            <View style={styles.editNameHeader}>
              <Text style={styles.editNameTitle}>Cập nhật thông tin cá nhân</Text>
              <TouchableOpacity onPress={() => setIsEditNameModal(false)}>
                <MaterialIcons name="close" size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Tên hiển thị *</Text>
            <TextInput
              style={styles.textInput}
              value={newName}
              onChangeText={setNewName}
              placeholder="Nhập họ và tên của bạn..."
              placeholderTextColor="#94a3b8"
            />

            <Text style={[styles.inputLabel, { marginTop: 10 }]}>Tiểu sử ngắn (Bio)</Text>
            <TextInput
              style={styles.textInput}
              value={newBio}
              onChangeText={setNewBio}
              placeholder="VD: Đam mê khám phá ẩm thực & văn hóa Việt Nam..."
              placeholderTextColor="#94a3b8"
            />

            <Text style={[styles.inputLabel, { marginTop: 10 }]}>Thông tin liên hệ (SĐT / Mạng xã hội)</Text>
            <TextInput
              style={styles.textInput}
              value={newPhone}
              onChangeText={setNewPhone}
              placeholder="VD: 0905xxxxxx"
              placeholderTextColor="#94a3b8"
            />

            <View style={styles.editNameActionRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setIsEditNameModal(false)}
                disabled={isSavingProfile}
              >
                <Text style={styles.cancelBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveName}
                disabled={isSavingProfile}
              >
                {isSavingProfile ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.saveBtnText}>Lưu thay đổi</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  topBarTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },

  // User Card
  userCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
    marginBottom: 20,
  },
  avatarWrapper: {
    position: 'relative',
    marginBottom: 12,
  },
  avatarImg: {
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 3,
    borderColor: '#dbeafe',
  },
  avatarPlaceholder: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: '#2563eb',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#dbeafe',
  },
  avatarPlaceholderText: {
    fontSize: 34,
    fontWeight: '800',
    color: '#ffffff',
  },
  avatarEditBtn: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#2563eb',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  userNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  userNameText: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0f172a',
  },
  editNameBtn: {
    padding: 4,
  },
  userEmailText: {
    fontSize: 13,
    color: '#64748b',
    marginBottom: 14,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  verifiedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#16a34a',
  },
  providerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  providerBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },

  // Sections
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  photoCountText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  loadingBox: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748b',
  },

  // Stats Grid
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 4,
  },
  statCard: {
    width: (width - 32 - 12) / 2,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  statIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
  },

  // Experience Gallery
  emptyGalleryBox: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderStyle: 'dashed',
    marginBottom: 20,
  },
  emptyGalleryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 4,
  },
  emptyGallerySub: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    lineHeight: 18,
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 24,
  },
  photoItem: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#e2e8f0',
  },
  photoImg: {
    width: '100%',
    height: '100%',
  },
  photoOverlayBadge: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: 4,
    paddingVertical: 3,
  },
  photoOverlayText: {
    fontSize: 9,
    color: '#ffffff',
    fontWeight: '600',
    textAlign: 'center',
  },

  // Logout Button
  logoutBtn: {
    backgroundColor: '#fee2e2',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fca5a5',
  },
  logoutInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ef4444',
  },

  // Photo Modal
  photoModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  photoModalContent: {
    width: '100%',
    maxHeight: '90%',
    alignItems: 'center',
  },
  closePhotoBtn: {
    alignSelf: 'flex-end',
    padding: 8,
    marginBottom: 10,
  },
  photoModalImg: {
    width: '100%',
    height: 320,
    borderRadius: 16,
    marginBottom: 16,
  },
  photoModalInfoBox: {
    width: '100%',
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    borderRadius: 14,
    padding: 14,
  },
  photoModalDestName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
  },
  photoModalTripTitle: {
    fontSize: 12,
    color: '#94a3b8',
    marginBottom: 2,
  },
  photoModalDate: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 6,
  },
  photoModalCaption: {
    fontSize: 13,
    color: '#e2e8f0',
    fontStyle: 'italic',
    lineHeight: 18,
  },

  // Edit Name Modal
  editNameBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  editNameModalCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  editNameHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  editNameTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0f172a',
    marginBottom: 20,
  },
  editNameActionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  saveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
});
