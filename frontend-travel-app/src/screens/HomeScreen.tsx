import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as ImagePicker from 'expo-image-picker';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MainStackParamList } from '../navigation/AppNavigator';
import { useAuth } from '../context/AuthContext';
import {
  AppNotification,
  PlaceReview,
  Trip,
  tripsApi,
} from '../services/trips.api';

type HomeScreenProps = {
  navigation: NativeStackNavigationProp<MainStackParamList, 'Home'>;
};

const formatDateDisplay = (dateString?: string): string => {
  if (!dateString) return '';
  const parts = dateString.split('T')[0].split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateString;
};

const formatVnd = (amount?: number): string => {
  if (!amount) return '0 đ';
  return Number(amount).toLocaleString('vi-VN') + ' đ';
};

const SUGGESTED_TAGS = [
  'View đẹp',
  'Giá bình dân',
  'Phù hợp đi đêm',
  'Thân thiện gia đình',
  'Có chỗ đậu xe',
];

const DEFAULT_COLLECTIONS = [
  'Lịch trình yêu thích',
  'Kế hoạch mùa hè',
  'Ẩm thực miền Trung',
  'Phượt cuối tuần',
];

export default function HomeScreen({ navigation }: HomeScreenProps) {
  const { user } = useAuth();

  // Tab điều hướng chính trên Home: MY_TRIPS | EXPLORE | REVIEWS
  const [activeTab, setActiveTab] = useState<'MY_TRIPS' | 'EXPLORE' | 'REVIEWS'>('MY_TRIPS');

  // ── 1. State Chuyến đi của tôi ──
  const [userTrips, setUserTrips] = useState<Trip[]>([]);
  const [isLoadingTrips, setIsLoadingTrips] = useState<boolean>(false);

  // ── 2. State Tìm kiếm & Khám phá (Mục 4 & 5) ──
  const [publicTrips, setPublicTrips] = useState<Trip[]>([]);
  const [nearbyPlaces, setNearbyPlaces] = useState<any[]>([]);
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);
  const [budgetFilter, setBudgetFilter] = useState<string>('ALL');
  const [durationFilter, setDurationFilter] = useState<string>('ALL');
  const [styleFilter, setStyleFilter] = useState<string>('ALL');
  const [followedUsers, setFollowedUsers] = useState<Record<string, boolean>>({});

  // Modal Lưu Bookmark vào Bộ sưu tập (Mục 4.4)
  const [bookmarkModalTripId, setBookmarkModalTripId] = useState<string | null>(null);
  const [selectedCollection, setSelectedCollection] = useState<string>('Lịch trình yêu thích');
  const [customCollectionName, setCustomCollectionName] = useState<string>('');

  // ── 3. State Đánh giá & Review địa điểm (Mục 3) ──
  const [reviewsData, setReviewsData] = useState<{
    average_rating: number;
    review_count: number;
    tag_stats: Record<string, number>;
    reviews: PlaceReview[];
  }>({ average_rating: 0, review_count: 0, tag_stats: {}, reviews: [] });
  const [reviewSearchPlace, setReviewSearchPlace] = useState<string>('');
  const [reviewCategoryFilter, setReviewCategoryFilter] = useState<string>('ALL');
  const [reviewTagFilter, setReviewTagFilter] = useState<string>('');

  // Modal Viết đánh giá địa điểm (Mục 3.1, 3.2, 3.3)
  const [isReviewModalVisible, setIsReviewModalVisible] = useState<boolean>(false);
  const [revPlaceName, setRevPlaceName] = useState<string>('');
  const [revCategory, setRevCategory] = useState<string>('Tham quan');
  const [revRating, setRevRating] = useState<number>(5);
  const [revComment, setRevComment] = useState<string>('');
  const [revTags, setRevTags] = useState<string[]>(['View đẹp']);
  const [showTipsSection, setShowTipsSection] = useState<boolean>(false);
  const [revBestTime, setRevBestTime] = useState<string>('');
  const [revTicketPrice, setRevTicketPrice] = useState<string>('');
  const [revTipsNote, setRevTipsNote] = useState<string>('');
  const [revImages, setRevImages] = useState<string[]>([]);
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);

  // ── 4. State Thông báo thời gian thực (Mục 5.4) ──
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isNotifModalVisible, setIsNotifModalVisible] = useState<boolean>(false);

  const loadAllHomeData = useCallback(async () => {
    try {
      setIsLoadingTrips(true);
      const [myTripsRes, discoverRes, reviewsRes, notifRes] = await Promise.all([
        tripsApi.getTrips().catch(() => []),
        tripsApi
          .discoverPublicTrips({
            search: searchKeyword,
            budgetRange: budgetFilter,
            durationRange: durationFilter,
            travelStyle: styleFilter,
          })
          .catch(() => ({ trips: [], featured_trips: [], nearby_places: [] })),
        tripsApi
          .getPlaceReviews({
            placeName: reviewSearchPlace,
            category: reviewCategoryFilter,
            tag: reviewTagFilter,
          })
          .catch(() => ({ average_rating: 0, review_count: 0, tag_stats: {}, reviews: [] })),
        tripsApi.getNotifications().catch(() => ({ unread_count: 0, notifications: [] })),
      ]);

      setUserTrips(myTripsRes || []);
      setPublicTrips(discoverRes.trips || []);
      setNearbyPlaces(discoverRes.nearby_places || []);
      setReviewsData(reviewsRes);
      setNotifications(notifRes.notifications || []);
      setUnreadCount(notifRes.unread_count || 0);
    } finally {
      setIsLoadingTrips(false);
    }
  }, [
    searchKeyword,
    budgetFilter,
    durationFilter,
    styleFilter,
    reviewSearchPlace,
    reviewCategoryFilter,
    reviewTagFilter,
  ]);

  useFocusEffect(
    useCallback(() => {
      loadAllHomeData();
    }, [loadAllHomeData]),
  );

  const handleDeleteTrip = (tripId: string, tripTitle: string) => {
    Alert.alert(
      'Xóa chuyến đi',
      `Bạn có chắc chắn muốn xóa chuyến đi "${tripTitle}" không? Hành động này sẽ xóa toàn bộ lịch trình và không thể hoàn tác.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa chuyến đi',
          style: 'destructive',
          onPress: async () => {
            try {
              await tripsApi.deleteTrip(tripId);
              setUserTrips((prev) => prev.filter((t) => t.id !== tripId));
              Alert.alert('Thành công', 'Đã xóa chuyến đi thành công!');
            } catch (err: any) {
              const msg =
                err.response?.data?.message ||
                'Không thể xóa chuyến đi. Vui lòng thử lại sau.';
              Alert.alert('Lỗi', msg);
            }
          },
        },
      ],
    );
  };

  // Thả tim lịch trình (Mục 5.3)
  const handleToggleLikeTrip = async (tripId: string) => {
    try {
      const res = await tripsApi.toggleTripLike(tripId, user?.fullName || user?.email);
      setPublicTrips((prev) =>
        prev.map((t) =>
          t.id === tripId
            ? { ...t, is_liked: res.is_liked, likes_count: res.likes_count }
            : t,
        ),
      );
    } catch {}
  };

  // Theo dõi tác giả (Mục 5.2)
  const handleToggleFollow = async (targetUserId: string, targetName?: string) => {
    try {
      const res = await tripsApi.toggleFollowUser({
        target_user_id: targetUserId,
        target_user_name: targetName,
        follower_name: user?.fullName || user?.email,
      });
      setFollowedUsers((prev) => ({ ...prev, [targetUserId]: res.is_following }));
      Alert.alert(
        res.is_following ? 'Đã theo dõi' : 'Đã bỏ theo dõi',
        res.is_mutual_friend
          ? `Bạn và ${targetName || 'người dùng này'} đã trở thành Bạn bè (Theo dõi hai chiều)!`
          : res.is_following
            ? `Đã theo dõi ${targetName || 'tác giả'}.`
            : `Đã hủy theo dõi ${targetName || 'tác giả'}.`,
      );
    } catch {}
  };

  // Lưu lịch trình vào bộ sưu tập cá nhân (Mục 4.4)
  const handleConfirmBookmark = async () => {
    if (!bookmarkModalTripId) return;
    const finalCol = customCollectionName.trim() || selectedCollection;
    try {
      const res = await tripsApi.toggleBookmarkTrip(bookmarkModalTripId, finalCol);
      setPublicTrips((prev) =>
        prev.map((t) =>
          t.id === bookmarkModalTripId ? { ...t, is_bookmarked: res.is_bookmarked } : t,
        ),
      );
      setBookmarkModalTripId(null);
      setCustomCollectionName('');
      Alert.alert('Đã lưu lịch trình', `Đã thêm vào bộ sưu tập "${finalCol}". Bạn có thể xem lại trong trang Hồ sơ cá nhân.`);
    } catch {
      Alert.alert('Lỗi', 'Không thể lưu lịch trình lúc này.');
    }
  };

  // Chọn ảnh cho Đánh giá địa điểm (Mục 3.2)
  const handlePickReviewImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.5,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        setRevImages((prev) => [...prev, result.assets[0].uri]);
      }
    } catch {}
  };

  // Gửi đánh giá địa điểm công khai (Mục 3.1, 3.2, 3.3)
  const handleSubmitPlaceReview = async () => {
    if (!revPlaceName.trim() || !revComment.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên địa điểm và nội dung nhận xét.');
      return;
    }
    try {
      setIsSubmittingReview(true);
      const res = await tripsApi.addPlaceReview({
        place_name: revPlaceName.trim(),
        category: revCategory,
        rating: revRating,
        comment: revComment.trim(),
        media_urls: revImages,
        tips:
          revBestTime.trim() || revTicketPrice.trim() || revTipsNote.trim()
            ? {
                best_time: revBestTime.trim() || undefined,
                ticket_price: revTicketPrice.trim() || undefined,
                tips_note: revTipsNote.trim() || undefined,
              }
            : undefined,
        tags: revTags,
        user_name: user?.fullName || user?.email?.split('@')[0] || 'Du khách',
      });
      setReviewsData(res);
      setIsReviewModalVisible(false);
      setRevPlaceName('');
      setRevComment('');
      setRevBestTime('');
      setRevTicketPrice('');
      setRevTipsNote('');
      setRevImages([]);
      Alert.alert('Cảm ơn bạn!', 'Đánh giá địa điểm đã được đăng công khai cho cộng đồng.');
    } catch {
      Alert.alert('Lỗi', 'Không thể gửi đánh giá lúc này.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const avatarLetter = user?.fullName
    ? user.fullName.charAt(0).toUpperCase()
    : user?.email?.charAt(0).toUpperCase() ?? '?';

  return (
    <SafeAreaView style={styles.container}>
      {/* ── Header với Chuông Thông báo (Mục 5.4) & Avatar Hồ sơ (Mục 6) ── */}
      <View style={styles.topBar}>
        <View style={styles.appNameRow}>
          <MaterialIcons name="flight-takeoff" size={22} color="#2563eb" style={{ marginRight: 8 }} />
          <Text style={styles.appName}>TravelApp</Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <TouchableOpacity
            style={styles.notifBtn}
            onPress={() => setIsNotifModalVisible(true)}
            activeOpacity={0.8}
          >
            <MaterialIcons name="notifications-none" size={24} color="#1e293b" />
            {unreadCount > 0 && (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.profileBtn}
            onPress={() => navigation.navigate('Profile')}
            activeOpacity={0.8}
          >
            {user?.avatarUrl ? (
              <Image source={{ uri: user.avatarUrl }} style={styles.profileAvatarImg} />
            ) : (
              <View style={styles.profileAvatarPlaceholder}>
                <Text style={styles.profileAvatarText}>{avatarLetter}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 110 }}>
        {/* ═══════════════════════════════════════════════════════════════════════
            TAB 1: LỊCH TRÌNH CỦA TÔI (MỤC 1.1)
           ═══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'MY_TRIPS' && (
          <>
            <View style={styles.welcomeBanner}>
              <Text style={styles.welcomeGreeting}>Xin chào, {user?.fullName || 'bạn'} 👋</Text>
              <Text style={styles.welcomeSub}>
                Lên kế hoạch, chia ngày và khám phá các địa danh du lịch tuyệt vời.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.createTripBtn}
              onPress={() => navigation.navigate('CreateTrip')}
              activeOpacity={0.85}
            >
              <View style={styles.createTripIconCircle}>
                <MaterialIcons name="add" size={24} color="#2563eb" />
              </View>
              <View style={styles.createTripContent}>
                <Text style={styles.createTripTitle}>Tạo chuyến đi mới</Text>
                <Text style={styles.createTripSubtitle}>
                  Nhập tên, chọn ngày, ngân sách & phong cách chuyến đi
                </Text>
              </View>
              <View style={styles.createTripActionBadge}>
                <Text style={styles.createTripActionText}>+ Tạo mới</Text>
              </View>
            </TouchableOpacity>

            {isLoadingTrips ? (
              <ActivityIndicator size="small" color="#2563eb" style={{ marginTop: 20 }} />
            ) : userTrips.length > 0 ? (
              <View style={styles.userTripsSection}>
                <View style={styles.sectionHeaderRow}>
                  <MaterialIcons name="event-note" size={18} color="#1e293b" style={{ marginRight: 6 }} />
                  <Text style={styles.userTripsTitle}>Chuyến đi của bạn ({userTrips.length})</Text>
                </View>

                {userTrips.map((item) => {
                  const dayCount = item.trip_days?.length || 1;
                  const dateRangeStr = `${formatDateDisplay(item.start_date)} - ${formatDateDisplay(item.end_date)}`;

                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={styles.userTripCard}
                      onPress={() => navigation.navigate('TripDetail', { tripId: item.id, mode: 'manage' })}
                      activeOpacity={0.88}
                    >
                      <View style={styles.userTripCardTop}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
                          <MaterialIcons name="place" size={16} color="#2563eb" style={{ marginRight: 4 }} />
                          <Text style={styles.userTripTitle} numberOfLines={1}>
                            {item.title}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          {item.my_role && item.my_role !== 'OWNER' && (
                            <View style={[styles.userTripBadge, { backgroundColor: '#fef3c7' }]}>
                              <Text style={[styles.userTripBadgeText, { color: '#b45309' }]}>
                                {item.my_role === 'EDITOR' ? 'Nhóm • Chỉnh sửa' : 'Nhóm • Chỉ xem'}
                              </Text>
                            </View>
                          )}
                          {item.travel_style && (
                            <View style={[styles.userTripBadge, { backgroundColor: '#f0fdf4' }]}>
                              <Text style={[styles.userTripBadgeText, { color: '#15803d' }]}>
                                {item.travel_style}
                              </Text>
                            </View>
                          )}
                          <View style={styles.userTripBadge}>
                            <Text style={styles.userTripBadgeText}>{dayCount} ngày</Text>
                          </View>
                          {(!item.my_role || item.my_role === 'OWNER') && (
                            <TouchableOpacity
                              style={styles.deleteTripBtn}
                              onPress={() => handleDeleteTrip(item.id, item.title)}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                              <MaterialIcons name="delete-outline" size={16} color="#ef4444" />
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>

                      {item.description ? (
                        <Text style={styles.userTripDesc} numberOfLines={2}>
                          {item.description}
                        </Text>
                      ) : null}

                      <View style={styles.userTripCardFooter}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <MaterialIcons name="date-range" size={13} color="#64748b" style={{ marginRight: 4 }} />
                            <Text style={styles.userTripDate}>{dateRangeStr}</Text>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <MaterialIcons
                              name={
                                item.privacy === 'PRIVATE'
                                  ? 'lock'
                                  : item.privacy === 'FRIENDS'
                                    ? 'group'
                                    : 'public'
                              }
                              size={13}
                              color="#64748b"
                              style={{ marginRight: 3 }}
                            />
                            <Text style={styles.userTripDate}>
                              {item.privacy === 'PRIVATE'
                                ? 'Riêng tư'
                                : item.privacy === 'FRIENDS'
                                  ? 'Bạn bè'
                                  : 'Công khai'}
                            </Text>
                          </View>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Text style={styles.userTripActionText}>Xem chi tiết</Text>
                          <MaterialIcons name="chevron-right" size={16} color="#2563eb" />
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </>
        )}

        {/* ═══════════════════════════════════════════════════════════════════════
            TAB 2: TÌM KIẾM & KHÁM PHÁ LỊCH TRÌNH CÔNG KHAI (MỤC 4 & MỤC 5)
           ═══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'EXPLORE' && (
          <View style={{ paddingHorizontal: 16 }}>
            {/* Thanh tìm kiếm từ khóa (Mục 4.1) & Nút Bộ lọc nâng cao (Mục 4.2) */}
            <View style={styles.searchRow}>
              <View style={styles.searchInputWrap}>
                <MaterialIcons name="search" size={18} color="#64748b" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Tìm lịch trình công khai (Đà Lạt, Đà Nẵng, Hội An...)"
                  placeholderTextColor="#94a3b8"
                  value={searchKeyword}
                  onChangeText={setSearchKeyword}
                />
                {searchKeyword ? (
                  <TouchableOpacity onPress={() => setSearchKeyword('')}>
                    <MaterialIcons name="close" size={16} color="#94a3b8" />
                  </TouchableOpacity>
                ) : null}
              </View>
              <TouchableOpacity
                style={[styles.filterToggleBtn, showAdvancedFilters && styles.filterToggleBtnActive]}
                onPress={() => setShowAdvancedFilters((prev) => !prev)}
              >
                <MaterialIcons
                  name="tune"
                  size={18}
                  color={showAdvancedFilters ? '#ffffff' : '#2563eb'}
                />
              </TouchableOpacity>
            </View>

            {/* Bộ lọc nâng cao đa tiêu chí (Mục 4.2) */}
            {showAdvancedFilters && (
              <View style={styles.filterCard}>
                <Text style={styles.filterTitle}>Khoảng ngân sách ước tính:</Text>
                <View style={styles.filterChipsWrap}>
                  {[
                    { key: 'ALL', label: 'Tất cả' },
                    { key: 'LOW', label: 'Thấp (≤ 3tr)' },
                    { key: 'MID', label: 'TB (3 - 7tr)' },
                    { key: 'HIGH', label: 'Cao (> 7tr)' },
                  ].map((b) => (
                    <TouchableOpacity
                      key={b.key}
                      style={[styles.filterChip, budgetFilter === b.key && styles.filterChipActive]}
                      onPress={() => setBudgetFilter(b.key)}
                    >
                      <Text style={[styles.filterChipText, budgetFilter === b.key && styles.filterChipTextActive]}>
                        {b.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.filterTitle}>Thời lượng chuyến đi:</Text>
                <View style={styles.filterChipsWrap}>
                  {[
                    { key: 'ALL', label: 'Tất cả' },
                    { key: 'SHORT', label: '1 - 3 ngày' },
                    { key: 'MEDIUM', label: '4 - 7 ngày' },
                    { key: 'LONG', label: 'Trên 7 ngày' },
                  ].map((d) => (
                    <TouchableOpacity
                      key={d.key}
                      style={[styles.filterChip, durationFilter === d.key && styles.filterChipActive]}
                      onPress={() => setDurationFilter(d.key)}
                    >
                      <Text style={[styles.filterChipText, durationFilter === d.key && styles.filterChipTextActive]}>
                        {d.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.filterTitle}>Phong cách chuyến đi:</Text>
                <View style={styles.filterChipsWrap}>
                  {['ALL', 'Nghỉ dưỡng', 'Phượt', 'Ẩm thực', 'Gia đình', 'Cặp đôi', 'Nhóm bạn'].map((s) => (
                    <TouchableOpacity
                      key={s}
                      style={[styles.filterChip, styleFilter === s && styles.filterChipActive]}
                      onPress={() => setStyleFilter(s)}
                    >
                      <Text style={[styles.filterChipText, styleFilter === s && styles.filterChipTextActive]}>
                        {s === 'ALL' ? 'Tất cả' : s}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Địa điểm Hot xung quanh >= 4.0 sao (Mục 4.3) */}
            <View style={{ marginTop: 14, marginBottom: 8 }}>
              <View style={styles.sectionHeaderRow}>
                <MaterialIcons name="near-me" size={18} color="#ea580c" style={{ marginRight: 6 }} />
                <Text style={styles.userTripsTitle}>Địa điểm Hot xung quanh (≥ 4.0★)</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {nearbyPlaces.map((np, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={styles.nearbyCard}
                    onPress={() => {
                      setReviewSearchPlace(np.name);
                      setActiveTab('REVIEWS');
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View style={styles.nearbyCatBadge}>
                        <Text style={styles.nearbyCatText}>{np.category}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                        <MaterialIcons name="star" size={14} color="#f59e0b" />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a' }}>
                          {np.average_rating}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.nearbyName} numberOfLines={1}>
                      {np.name}
                    </Text>
                    <Text style={styles.nearbyAddr} numberOfLines={1}>
                      {np.address}
                    </Text>
                    <Text style={styles.nearbyDist}>Cách bạn ~{np.distance_km} km • {np.review_count} đánh giá</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Danh sách Lịch trình Công khai & Bảng tin Cộng đồng (Mục 4.1, 4.3, 4.4, 5.2) */}
            <View style={{ marginTop: 12 }}>
              <View style={styles.sectionHeaderRow}>
                <MaterialIcons name="public" size={18} color="#2563eb" style={{ marginRight: 6 }} />
                <Text style={styles.userTripsTitle}>
                  Lịch trình công khai & Bảng tin ({publicTrips.length})
                </Text>
              </View>

              {publicTrips.length === 0 ? (
                <View style={styles.emptyBox}>
                  <MaterialIcons name="search-off" size={36} color="#94a3b8" />
                  <Text style={styles.emptyText}>Không tìm thấy lịch trình công khai phù hợp bộ lọc.</Text>
                </View>
              ) : (
                publicTrips.map((item) => {
                  const isOwn = item.user_id === user?.id;
                  const isFollowed = !!followedUsers[item.user_id];

                  return (
                    <View key={item.id} style={styles.userTripCard}>
                      {/* Tác giả & Nút Theo dõi (Mục 5.2) */}
                      <View style={styles.authorHeaderRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <View style={styles.authorAvatarMini}>
                            <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>
                              {(item.author_name || 'D').charAt(0).toUpperCase()}
                            </Text>
                          </View>
                          <Text style={styles.authorNameText}>{item.author_name || 'Du khách'}</Text>
                          {item.travel_style && (
                            <View style={[styles.userTripBadge, { backgroundColor: '#eff6ff' }]}>
                              <Text style={styles.userTripBadgeText}>{item.travel_style}</Text>
                            </View>
                          )}
                        </View>
                        {!isOwn && (
                          <TouchableOpacity
                            style={[styles.followBtn, isFollowed && styles.followBtnActive]}
                            onPress={() => handleToggleFollow(item.user_id, item.author_name)}
                          >
                            <Text style={[styles.followBtnText, isFollowed && styles.followBtnTextActive]}>
                              {isFollowed ? 'Đang theo dõi' : '+ Theo dõi'}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      <TouchableOpacity
                        onPress={() => navigation.navigate('TripDetail', { tripId: item.id, mode: 'manage' })}
                      >
                        <Text style={[styles.userTripTitle, { marginTop: 4 }]}>{item.title}</Text>
                        {item.description ? (
                          <Text style={styles.userTripDesc} numberOfLines={2}>
                            {item.description}
                          </Text>
                        ) : null}
                        <View style={{ flexDirection: 'row', gap: 12, marginTop: 6 }}>
                          <Text style={styles.userTripDate}>
                            ⏱ {item.day_count || item.trip_days?.length || 1} ngày
                          </Text>
                          <Text style={styles.userTripDate}>
                            💰 Dự kiến: {formatVnd(item.estimated_budget)}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      {/* Thanh tương tác xã hội: Like, Comment, Bookmark, Xem chi tiết */}
                      <View style={[styles.userTripCardFooter, { marginTop: 10 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                          <TouchableOpacity
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                            onPress={() => handleToggleLikeTrip(item.id)}
                          >
                            <MaterialIcons
                              name={item.is_liked ? 'favorite' : 'favorite-border'}
                              size={18}
                              color={item.is_liked ? '#ef4444' : '#64748b'}
                            />
                            <Text style={{ fontSize: 12, color: '#475569', fontWeight: '600' }}>
                              {item.likes_count || 0}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                            onPress={() => navigation.navigate('TripDetail', { tripId: item.id, mode: 'manage' })}
                          >
                            <MaterialIcons name="chat-bubble-outline" size={16} color="#64748b" />
                            <Text style={{ fontSize: 12, color: '#475569', fontWeight: '600' }}>
                              {item.comments_count || 0}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                            onPress={() => setBookmarkModalTripId(item.id)}
                          >
                            <MaterialIcons
                              name={item.is_bookmarked ? 'bookmark' : 'bookmark-border'}
                              size={18}
                              color={item.is_bookmarked ? '#2563eb' : '#64748b'}
                            />
                            <Text style={{ fontSize: 12, color: item.is_bookmarked ? '#2563eb' : '#475569', fontWeight: '600' }}>
                              {item.is_bookmarked ? 'Đã lưu' : 'Lưu'}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                          style={{ flexDirection: 'row', alignItems: 'center' }}
                          onPress={() => navigation.navigate('TripDetail', { tripId: item.id, mode: 'manage' })}
                        >
                          <Text style={styles.userTripActionText}>Xem & Sao chép</Text>
                          <MaterialIcons name="chevron-right" size={16} color="#2563eb" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </View>
        )}

        {/* ═══════════════════════════════════════════════════════════════════════
            TAB 3: ĐÁNH GIÁ & REVIEW ĐỊA ĐIỂM (MỤC 3.1, 3.2, 3.3)
           ═══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'REVIEWS' && (
          <View style={{ paddingHorizontal: 16 }}>
            {/* Thẻ Tổng quan điểm Rating & Nút Viết Đánh Giá */}
            <View style={styles.reviewOverviewCard}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, color: '#64748b', fontWeight: '600' }}>
                  Đánh giá Cộng đồng Du lịch
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                  <Text style={{ fontSize: 26, fontWeight: '800', color: '#0f172a' }}>
                    {reviewsData.average_rating || 5.0}
                  </Text>
                  <MaterialIcons name="star" size={20} color="#f59e0b" />
                  <Text style={{ fontSize: 12, color: '#64748b' }}>
                    ({reviewsData.review_count} bài đánh giá công khai)
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.writeReviewBtn}
                onPress={() => setIsReviewModalVisible(true)}
              >
                <MaterialIcons name="rate-review" size={16} color="#ffffff" />
                <Text style={styles.writeReviewBtnText}>+ Viết đánh giá</Text>
              </TouchableOpacity>
            </View>

            {/* Tìm kiếm theo tên địa điểm */}
            <View style={[styles.searchInputWrap, { marginBottom: 10 }]}>
              <MaterialIcons name="search" size={18} color="#64748b" />
              <TextInput
                style={styles.searchInput}
                placeholder="Tìm đánh giá theo tên địa điểm (Bà Nà, Hội An...)"
                placeholderTextColor="#94a3b8"
                value={reviewSearchPlace}
                onChangeText={setReviewSearchPlace}
              />
              {reviewSearchPlace ? (
                <TouchableOpacity onPress={() => setReviewSearchPlace('')}>
                  <MaterialIcons name="close" size={16} color="#94a3b8" />
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Lọc theo Danh mục chính (Mục 3.3) */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 10 }}>
              {['ALL', 'Tham quan', 'Ẩm thực', 'Lưu trú', 'Giải trí'].map((cat) => {
                const isSelected = reviewCategoryFilter === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.filterChip, isSelected && styles.filterChipActive]}
                    onPress={() => setReviewCategoryFilter(cat)}
                  >
                    <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                      {cat === 'ALL' ? 'Tất cả danh mục' : cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Thống kê & Lọc nhanh theo Tag đặc điểm (Mục 3.3) */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {Object.entries(reviewsData.tag_stats || {}).map(([tag, count]) => {
                const isSelected = reviewTagFilter === tag;
                return (
                  <TouchableOpacity
                    key={tag}
                    style={[styles.tagStatChip, isSelected && styles.tagStatChipActive]}
                    onPress={() => setReviewTagFilter((prev) => (prev === tag ? '' : tag))}
                  >
                    <Text style={[styles.tagStatText, isSelected && { color: '#2563eb', fontWeight: '700' }]}>
                      #{tag} ({count})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Danh sách bài Review địa điểm */}
            {reviewsData.reviews.map((rev) => (
              <View key={rev.id} style={styles.reviewCard}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.reviewPlaceName}>{rev.place_name}</Text>
                    <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      Bởi <Text style={{ fontWeight: '700', color: '#334155' }}>{rev.user_name}</Text> •{' '}
                      {formatDateDisplay(rev.created_at)}
                    </Text>
                  </View>
                  <View style={styles.ratingBadge}>
                    <MaterialIcons name="star" size={14} color="#f59e0b" />
                    <Text style={styles.ratingBadgeText}>{rev.rating}.0</Text>
                  </View>
                </View>

                <Text style={styles.reviewCommentText}>{rev.comment}</Text>

                {/* Mẹo / Lưu ý thực tế (Tips - Mục 3.2) */}
                {rev.tips && (rev.tips.best_time || rev.tips.ticket_price || rev.tips.tips_note) && (
                  <View style={styles.tipsBox}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}>
                      <MaterialIcons name="lightbulb-outline" size={14} color="#d97706" />
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#b45309' }}>
                        Mẹo & Lưu ý tham khảo (Tips):
                      </Text>
                    </View>
                    {rev.tips.best_time ? (
                      <Text style={styles.tipItemText}>• Giờ lý tưởng: {rev.tips.best_time}</Text>
                    ) : null}
                    {rev.tips.ticket_price ? (
                      <Text style={styles.tipItemText}>• Giá vé tham khảo: {rev.tips.ticket_price}</Text>
                    ) : null}
                    {rev.tips.tips_note ? (
                      <Text style={styles.tipItemText}>• Lưu ý trang phục/thời tiết: {rev.tips.tips_note}</Text>
                    ) : null}
                  </View>
                )}

                {/* Hình ảnh đính kèm */}
                {rev.media_urls && rev.media_urls.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                    {rev.media_urls.map((uri, i) => (
                      <Image
                        key={i}
                        source={{ uri }}
                        style={{ width: 90, height: 70, borderRadius: 8, marginRight: 8 }}
                      />
                    ))}
                  </ScrollView>
                )}

                {/* Các thẻ Tag đặc điểm */}
                {rev.tags && rev.tags.length > 0 && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {rev.tags.map((t, i) => (
                      <View key={i} style={styles.reviewTagBadge}>
                        <Text style={styles.reviewTagText}>#{t}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* ═════════════════════════════════════════════════════════════════════════
          THANH TAB BAR LIQUID GLASS NỔI PHÍA DƯỚI (CHUẨN CLEAR iOS 27)
         ═════════════════════════════════════════════════════════════════════════ */}
      <View style={styles.liquidGlassDockWrap} pointerEvents="box-none">
        {(() => {
          const tabItems = (
            [
              { key: 'MY_TRIPS' as const, label: 'Lịch trình', fullLabel: 'Lịch trình của tôi', icon: 'event-note' as const },
              { key: 'EXPLORE' as const, label: 'Khám phá', fullLabel: 'Khám phá & Bảng tin', icon: 'explore' as const },
              { key: 'REVIEWS' as const, label: 'Đánh giá', fullLabel: 'Review Địa điểm', icon: 'star-rate' as const },
            ]
          ).map((tab) => {
            const isSelected = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={styles.liquidGlassTabBtn}
                onPress={() => setActiveTab(tab.key)}
                activeOpacity={0.75}
                accessibilityRole="tab"
                accessibilityLabel={tab.fullLabel}
                accessibilityState={{ selected: isSelected }}
              >
                <View style={[styles.liquidGlassIconPill, isSelected && styles.liquidGlassIconPillActive]}>
                  <MaterialIcons
                    name={tab.icon}
                    size={22}
                    color={isSelected ? '#2563eb' : '#1e293b'}
                  />
                  <Text
                    style={[
                      styles.liquidGlassTabLabel,
                      isSelected && styles.liquidGlassTabLabelActive,
                    ]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          });

          return isLiquidGlassAvailable() ? (
            <GlassView
              style={styles.liquidGlassNativeBar}
              glassEffectStyle="clear"
              colorScheme="light"
              isInteractive
            >
              {tabItems}
            </GlassView>
          ) : (
            <BlurView
              intensity={65}
              tint="systemChromeMaterialLight"
              style={styles.liquidGlassFallbackBar}
            >
              {tabItems}
            </BlurView>
          );
        })()}
      </View>

      {/* ═════════════════════════════════════════════════════════════════════════
          MODAL 1: LƯU LỊCH TRÌNH VÀO BỘ SƯU TẬP CÁ NHÂN (MỤC 4.4)
         ═════════════════════════════════════════════════════════════════════════ */}
      <Modal
        visible={!!bookmarkModalTripId}
        transparent
        animationType="fade"
        onRequestClose={() => setBookmarkModalTripId(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Lưu vào Bộ sưu tập cá nhân</Text>
            <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 10 }}>
              Chọn thư mục có sẵn hoặc tạo bộ sưu tập mới để tham khảo sau:
            </Text>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {DEFAULT_COLLECTIONS.map((col) => {
                const isSelected = selectedCollection === col && !customCollectionName.trim();
                return (
                  <TouchableOpacity
                    key={col}
                    style={[styles.filterChip, isSelected && styles.filterChipActive]}
                    onPress={() => {
                      setSelectedCollection(col);
                      setCustomCollectionName('');
                    }}
                  >
                    <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                      {col}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TextInput
              style={styles.modalInput}
              placeholder="Hoặc nhập tên Bộ sưu tập mới..."
              placeholderTextColor="#94a3b8"
              value={customCollectionName}
              onChangeText={setCustomCollectionName}
            />

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#94a3b8', flex: 1 }]}
                onPress={() => setBookmarkModalTripId(null)}
              >
                <Text style={styles.modalBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { flex: 1 }]}
                onPress={handleConfirmBookmark}
              >
                <Text style={styles.modalBtnText}>Lưu lại</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ═════════════════════════════════════════════════════════════════════════
          MODAL 2: VIẾT ĐÁNH GIÁ ĐỊA ĐIỂM KÈM TIPS & TAGS (MỤC 3.1, 3.2, 3.3)
         ═════════════════════════════════════════════════════════════════════════ */}
      <Modal
        visible={isReviewModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsReviewModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '88%', width: '92%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={styles.modalTitle}>Viết đánh giá địa điểm</Text>
              <TouchableOpacity onPress={() => setIsReviewModalVisible(false)}>
                <MaterialIcons name="close" size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Tên địa điểm *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="VD: Bà Nà Hills - Cầu Vàng, Phố Cổ Hội An..."
                placeholderTextColor="#94a3b8"
                value={revPlaceName}
                onChangeText={setRevPlaceName}
              />

              <Text style={styles.inputLabel}>Danh mục địa điểm</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {['Tham quan', 'Ẩm thực', 'Lưu trú', 'Giải trí'].map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.filterChip, revCategory === cat && styles.filterChipActive]}
                    onPress={() => setRevCategory(cat)}
                  >
                    <Text style={[styles.filterChipText, revCategory === cat && styles.filterChipTextActive]}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Chấm điểm chất lượng (1 - 5 sao)</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginVertical: 6 }}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity key={star} onPress={() => setRevRating(star)}>
                    <MaterialIcons
                      name={star <= revRating ? 'star' : 'star-border'}
                      size={30}
                      color="#f59e0b"
                    />
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Nhận xét chi tiết *</Text>
              <TextInput
                style={[styles.modalInput, { height: 70, textAlignVertical: 'top' }]}
                placeholder="Chia sẻ trải nghiệm thực tế của bạn tại địa điểm này..."
                placeholderTextColor="#94a3b8"
                multiline
                value={revComment}
                onChangeText={setRevComment}
              />

              {/* Gắn thẻ Tag đặc điểm (Mục 3.3) */}
              <Text style={styles.inputLabel}>Gắn thẻ (Tag) đặc điểm:</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {SUGGESTED_TAGS.map((tag) => {
                  const selected = revTags.includes(tag);
                  return (
                    <TouchableOpacity
                      key={tag}
                      style={[styles.filterChip, selected && styles.filterChipActive]}
                      onPress={() =>
                        setRevTags((prev) =>
                          prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
                        )
                      }
                    >
                      <Text style={[styles.filterChipText, selected && styles.filterChipTextActive]}>
                        #{tag}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Mở rộng: Thêm mẹo/lưu ý (Tips - Mục 3.2) */}
              <TouchableOpacity
                style={styles.tipsToggleHeader}
                onPress={() => setShowTipsSection((prev) => !prev)}
              >
                <MaterialIcons name="lightbulb-outline" size={16} color="#2563eb" />
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#2563eb', flex: 1 }}>
                  Thêm mẹo / lưu ý riêng (Giờ tham quan, Giá vé, Trang phục)
                </Text>
                <MaterialIcons
                  name={showTipsSection ? 'expand-less' : 'expand-more'}
                  size={18}
                  color="#2563eb"
                />
              </TouchableOpacity>

              {showTipsSection && (
                <View style={{ backgroundColor: '#f8fafc', padding: 10, borderRadius: 10, marginBottom: 10 }}>
                  <Text style={styles.inputLabel}>Thời gian tham quan tốt nhất</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="VD: 07:30 - 10:00 sáng hoặc 17:30 tối"
                    placeholderTextColor="#94a3b8"
                    value={revBestTime}
                    onChangeText={setRevBestTime}
                  />
                  <Text style={styles.inputLabel}>Giá vé tham khảo</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="VD: Miễn phí hoặc 150.000 đ/người"
                    placeholderTextColor="#94a3b8"
                    value={revTicketPrice}
                    onChangeText={setRevTicketPrice}
                  />
                  <Text style={styles.inputLabel}>Lưu ý về trang phục / thời tiết</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="VD: Mang giày thể thao, áo khoác mỏng..."
                    placeholderTextColor="#94a3b8"
                    value={revTipsNote}
                    onChangeText={setRevTipsNote}
                  />
                </View>
              )}

              {/* Ảnh thực tế */}
              <Text style={styles.inputLabel}>Bộ sưu tập ảnh thực tế:</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 6 }}>
                <TouchableOpacity style={styles.addImgBtn} onPress={handlePickReviewImage}>
                  <MaterialIcons name="add-a-photo" size={18} color="#2563eb" />
                  <Text style={{ fontSize: 10, color: '#2563eb', fontWeight: '700', marginTop: 2 }}>
                    Thêm ảnh
                  </Text>
                </TouchableOpacity>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {revImages.map((uri, i) => (
                    <Image
                      key={i}
                      source={{ uri }}
                      style={{ width: 60, height: 60, borderRadius: 8, marginRight: 6 }}
                    />
                  ))}
                </ScrollView>
              </View>

              <TouchableOpacity
                style={[styles.modalBtn, { marginTop: 14 }]}
                onPress={handleSubmitPlaceReview}
                disabled={isSubmittingReview}
              >
                <Text style={styles.modalBtnText}>
                  {isSubmittingReview ? 'Đang gửi...' : 'Hoàn tất & Xuất bản đánh giá'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ═════════════════════════════════════════════════════════════════════════
          MODAL 3: DANH SÁCH THÔNG BÁO THỜI GIAN THỰC (MỤC 5.4)
         ═════════════════════════════════════════════════════════════════════════ */}
      <Modal
        visible={isNotifModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsNotifModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { width: '90%', maxHeight: '75%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={styles.modalTitle}>Thông báo của bạn ({unreadCount} chưa đọc)</Text>
              <TouchableOpacity onPress={() => setIsNotifModalVisible(false)}>
                <MaterialIcons name="close" size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            {notifications.length === 0 ? (
              <View style={{ padding: 24, alignItems: 'center' }}>
                <MaterialIcons name="notifications-off" size={36} color="#94a3b8" />
                <Text style={{ fontSize: 13, color: '#64748b', marginTop: 8 }}>
                  Chưa có thông báo tương tác mới nào.
                </Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                {notifications.map((n) => (
                  <TouchableOpacity
                    key={n.id}
                    style={[
                      styles.notifItem,
                      !n.is_read && { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' },
                    ]}
                    onPress={async () => {
                      const res = await tripsApi.markNotificationRead(n.id);
                      setNotifications(res.notifications);
                      setUnreadCount(res.unread_count);
                      setIsNotifModalVisible(false);
                      if (n.trip_id) {
                        navigation.navigate('TripDetail', { tripId: n.trip_id, mode: 'manage' });
                      }
                    }}
                  >
                    <MaterialIcons
                      name={
                        n.type === 'LIKE_TRIP'
                          ? 'favorite'
                          : n.type === 'FOLLOW'
                            ? 'person-add'
                            : 'chat-bubble'
                      }
                      size={18}
                      color={n.type === 'LIKE_TRIP' ? '#ef4444' : '#2563eb'}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 12, color: '#0f172a', fontWeight: n.is_read ? '400' : '700' }}>
                        {n.message}
                      </Text>
                      <Text style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>
                        {formatDateDisplay(n.created_at)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f4ff' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#fff',
    elevation: 2,
  },
  appNameRow: { flexDirection: 'row', alignItems: 'center' },
  appName: { fontSize: 18, fontWeight: '700', color: '#1a1a2e' },
  notifBtn: { position: 'relative', padding: 4 },
  notifBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: '#ef4444',
    borderRadius: 9,
    minWidth: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  notifBadgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  profileBtn: { padding: 2 },
  profileAvatarImg: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: '#2563eb' },
  profileAvatarPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#2563eb',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileAvatarText: { color: '#fff', fontSize: 15, fontWeight: '800' },

  // iOS 27 Clear Liquid Glass Floating Bottom Tab Bar
  liquidGlassDockWrap: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 16,
    alignItems: 'center',
    zIndex: 50,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 10,
  },
  liquidGlassNativeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    height: 64,
    paddingHorizontal: 6,
    borderRadius: 34,
  },
  liquidGlassFallbackBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    height: 64,
    paddingHorizontal: 6,
    borderRadius: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    overflow: 'hidden',
  },
  liquidGlassTabBtn: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liquidGlassIconPill: {
    width: 88,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    backgroundColor: 'transparent',
  },
  liquidGlassIconPillActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.78)',
  },
  liquidGlassTabLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#1e293b',
  },
  liquidGlassTabLabelActive: {
    color: '#2563eb',
    fontWeight: '700',
  },

  welcomeBanner: {
    margin: 16,
    padding: 18,
    borderRadius: 16,
    backgroundColor: '#2563eb',
  },
  welcomeGreeting: { fontSize: 19, fontWeight: '700', color: '#fff', marginBottom: 4 },
  welcomeSub: { fontSize: 13, color: '#dbeafe', lineHeight: 19 },

  createTripBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#bfdbfe',
  },
  createTripIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#eff6ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  createTripContent: { flex: 1 },
  createTripTitle: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  createTripSubtitle: { fontSize: 11, color: '#64748b', marginTop: 2 },
  createTripActionBadge: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  createTripActionText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },

  userTripsSection: { marginHorizontal: 16, marginBottom: 8 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  userTripsTitle: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  userTripCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  userTripCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  userTripTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a', flex: 1 },
  userTripBadge: { backgroundColor: '#eff6ff', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  userTripBadgeText: { fontSize: 11, fontWeight: '700', color: '#2563eb' },
  deleteTripBtn: {
    padding: 5,
    borderRadius: 6,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  userTripDesc: { fontSize: 12, color: '#64748b', marginTop: 4 },
  userTripCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  userTripDate: { fontSize: 12, color: '#64748b' },
  userTripActionText: { fontSize: 12, fontWeight: '700', color: '#2563eb' },

  // Explore & Search
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  searchInput: { flex: 1, fontSize: 12, color: '#0f172a', marginLeft: 6 },
  filterToggleBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterToggleBtnActive: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  filterCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterTitle: { fontSize: 11, fontWeight: '700', color: '#334155', marginTop: 6, marginBottom: 4 },
  filterChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterChipActive: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  filterChipText: { fontSize: 11, color: '#475569', fontWeight: '500' },
  filterChipTextActive: { color: '#2563eb', fontWeight: '700' },

  nearbyCard: {
    width: 210,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  nearbyCatBadge: { backgroundColor: '#ffedd5', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  nearbyCatText: { fontSize: 10, fontWeight: '700', color: '#c2410c' },
  nearbyName: { fontSize: 13, fontWeight: '700', color: '#0f172a', marginTop: 6 },
  nearbyAddr: { fontSize: 11, color: '#64748b', marginTop: 2 },
  nearbyDist: { fontSize: 10, color: '#2563eb', fontWeight: '600', marginTop: 6 },

  authorHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  authorAvatarMini: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#2563eb',
    justifyContent: 'center',
    alignItems: 'center',
  },
  authorNameText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  followBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  followBtnActive: { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' },
  followBtnText: { fontSize: 10, fontWeight: '700', color: '#2563eb' },
  followBtnTextActive: { color: '#475569' },

  emptyBox: { backgroundColor: '#fff', borderRadius: 12, padding: 24, alignItems: 'center' },
  emptyText: { fontSize: 12, color: '#64748b', marginTop: 6, textAlign: 'center' },

  // Reviews tab
  reviewOverviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginTop: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  writeReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#2563eb',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  writeReviewBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  tagStatChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  tagStatChipActive: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  tagStatText: { fontSize: 11, color: '#475569' },
  reviewCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  reviewPlaceName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#fffbeb',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  ratingBadgeText: { fontSize: 12, fontWeight: '700', color: '#b45309' },
  reviewCommentText: { fontSize: 12, color: '#334155', lineHeight: 18, marginTop: 8 },
  tipsBox: {
    backgroundColor: '#fffbeb',
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#fef3c7',
  },
  tipItemText: { fontSize: 11, color: '#78350f', marginTop: 2 },
  reviewTagBadge: { backgroundColor: '#eff6ff', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  reviewTagText: { fontSize: 10, color: '#2563eb', fontWeight: '600' },

  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: { width: '88%', backgroundColor: '#ffffff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  inputLabel: { fontSize: 12, fontWeight: '600', color: '#334155', marginTop: 8, marginBottom: 4 },
  modalInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: '#0f172a',
  },
  modalBtn: { backgroundColor: '#2563eb', borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  modalBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  tipsToggleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    marginTop: 4,
  },
  addImgBtn: {
    width: 60,
    height: 60,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2563eb',
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
  },
  notifItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
});
