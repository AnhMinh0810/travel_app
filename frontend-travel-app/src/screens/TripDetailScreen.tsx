/**
 * TripDetailScreen.tsx
 * Hệ thống Quản lý Lịch trình & Theo dõi Trải nghiệm Du lịch Toàn diện:
 * 
 * PHẦN 1. Quản lý & Lập kế hoạch lịch trình:
 *  - Chức năng chính: Khởi tạo, chỉnh sửa, xem danh sách, sắp xếp thứ tự và lưu lịch trình.
 *  - Mở rộng 1: Lập lịch trình nhóm thời gian thực (Real-time Collaboration) — Mời bạn bè, phân quyền Editor/Viewer.
 *  - Mở rộng 2: Tự động gợi ý & Tối ưu hóa tuyến đường di chuyển (TSP 2-Opt) kèm thống kê km & thời gian di chuyển.
 *  - Mở rộng 3: Sao chép lịch trình từ người khác (Clone Public Plan) về kho cá nhân để tùy biến.
 * 
 * PHẦN 2. Theo dõi & Ghi nhận trải nghiệm:
 *  - Chức năng chính: Theo dõi tiến độ & Check-in thời gian thực (Timestamp, chuyển trạng thái Hoàn thành màu xanh lá).
 *  - Mở rộng 1: Viết nhật ký trải nghiệm đính kèm hình ảnh từ thư viện thiết bị.
 *  - Mở rộng 2: Định vị GPS vị trí hiện tại & Chỉ đường tiếp theo trực quan qua Google Maps.
 *  - Mở rộng 3: Quản lý & ghi nhận chi phí thực tế phát sinh (So sánh ngân sách dự kiến, biểu đồ % và cảnh báo vượt ngưỡng).
 */
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  PanResponder,
  Platform,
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
import MapView, { Callout, Marker, Polyline } from 'react-native-maps';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MainStackParamList } from '../navigation/AppNavigator';
import { useAuth } from '../context/AuthContext';
import {
  BudgetSummary,
  Destination,
  SearchDestination,
  Trip,
  TripActivity,
  TripComment,
  TripDay,
  TripExpense,
  TripJournal,
  TripMember,
  tripsApi,
} from '../services/trips.api';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type Props = NativeStackScreenProps<MainStackParamList, any>;

// ─── Danh mục địa điểm gợi ý nhanh phổ biến ──────────────────────────────────
const QUICK_DESTINATIONS = [
  { name: 'Cầu Rồng & Cá Chép Hóa Rồng', category: 'Tham quan', lat: 16.0612, lng: 108.2272, address: 'Nguyễn Văn Linh, Hải Châu, Đà Nẵng' },
  { name: 'Bà Nà Hills - Cầu Vàng', category: 'Tham quan', lat: 15.9958, lng: 107.9965, address: 'Hòa Ninh, Hòa Vang, Đà Nẵng' },
  { name: 'Bán đảo Sơn Trà & Chùa Linh Ứng', category: 'Tham quan', lat: 16.1009, lng: 108.2778, address: 'Hoàng Sa, Thọ Quang, Sơn Trà' },
  { name: 'Bãi biển Mỹ Khê', category: 'Tham quan', lat: 16.0597, lng: 108.2464, address: 'Võ Nguyên Giáp, Phước Mỹ, Sơn Trà, Đà Nẵng' },
  { name: 'Ngũ Hành Sơn (Non Nước)', category: 'Tham quan', lat: 16.0042, lng: 108.2635, address: '81 Huyền Trân Công Chúa, Ngũ Hành Sơn, Đà Nẵng' },
  { name: 'Phố Cổ Hội An', category: 'Tham quan', lat: 15.8801, lng: 108.3380, address: 'Phường Minh An, Hội An, Quảng Nam' },
  { name: 'Mì Quảng Bếp Trang', category: 'Ẩm thực', lat: 16.0625, lng: 108.2141, address: '441 Ông Ích Khiêm, Hải Châu, Đà Nẵng' },
  { name: 'Chợ Hàn Đà Nẵng', category: 'Mua sắm', lat: 16.0682, lng: 108.2244, address: '119 Trần Phú, Hải Châu 1' },
  { name: 'Đèo Hải Vân', category: 'Tham quan', lat: 16.1884, lng: 108.1317, address: 'Hải Vân Quan, Hòa Hiệp Bắc, Liên Chiểu, Đà Nẵng' },
  { name: 'Thác Suối Mơ (Hà Nha)', category: 'Tham quan', lat: 15.8620, lng: 108.0090, address: 'Hà Nha, Đại Đồng, Quảng Nam - Đà Nẵng' },
  { name: 'Khu du lịch Suối Mơ Đà Nẵng', category: 'Tham quan', lat: 16.0165, lng: 108.0719, address: 'Hòa Ninh, Hòa Vang, Đà Nẵng' },
  { name: 'Hồ Xuân Hương Đà Lạt', category: 'Tham quan', lat: 11.9404, lng: 108.4583, address: 'Phường 1, TP. Đà Lạt' },
  { name: 'Chợ Đêm Đà Lạt', category: 'Mua sắm', lat: 11.9427, lng: 108.4377, address: 'Nguyễn Thị Minh Khai, Phường 1, Đà Lạt' },
  { name: 'Quảng trường Lâm Viên', category: 'Tham quan', lat: 11.9366, lng: 108.4452, address: 'Đường Trần Quốc Toản, Phường 10, Đà Lạt' },
];

const EXPENSE_CATEGORIES: { key: string; label: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { key: 'FOOD', label: 'Ăn uống', icon: 'restaurant' },
  { key: 'TRANSPORT', label: 'Di chuyển', icon: 'directions-car' },
  { key: 'TICKET', label: 'Vé tham quan', icon: 'confirmation-number' },
  { key: 'ACCOMMODATION', label: 'Lưu trú', icon: 'hotel' },
  { key: 'OTHER', label: 'Khác', icon: 'category' },
];

const BUDGET_PRESETS = [3000000, 5000000, 10000000, 15000000, 20000000];

const formatCategoryTitleCase = (cat?: string): string => {
  if (!cat) return 'Tham quan';
  const c = cat.trim().toLowerCase();
  const map: Record<string, string> = {
    'tham quan': 'Tham quan',
    'ẩm thực': 'Ẩm thực',
    'mua sắm': 'Mua sắm',
    'cà phê': 'Cà phê',
    'cafe': 'Cà phê',
    'coffee': 'Cà phê',
    'lưu trú': 'Lưu trú',
    'khách sạn': 'Lưu trú',
    'hotel': 'Lưu trú',
    'check-in': 'Check-in',
    'checkin': 'Check-in',
    'giải trí': 'Giải trí',
  };
  return map[c] || cat.charAt(0).toUpperCase() + cat.slice(1).toLowerCase();
};

const LANDMARK_KEYWORDS_FE = [
  'hội an', 'phố cổ', 'bà nà', 'cầu rồng', 'sơn trà', 'ngũ hành sơn',
  'mỹ khê', 'hải vân', 'suối mơ', 'xuân hương', 'lâm viên',
];
const SHOPPING_KEYWORDS_FE = [
  'chợ hàn', 'chợ đêm', 'chợ cồn', 'chợ ', 'siêu thị', 'vincom', 'lotte', 'aeon', 'market', 'mall', 'mua sắm',
];
const CAFE_KEYWORDS_FE = ['cà phê', 'cafe', 'coffee', 'trà sữa'];
const STAY_KEYWORDS_FE = ['khách sạn', 'hotel', 'homestay', 'resort', 'villa', 'hostel', 'nhà nghỉ'];
const FOOD_KEYWORDS_FE = [
  'bếp trang', 'mì quảng', 'nhà hàng', 'quán ăn', 'quán nhậu', 'tiệm ăn',
  'cơm gà', 'cơm niêu', 'cơm tấm', 'phở ', 'quán phở', 'bún bò', 'bún chả',
  'bún đậu', 'bún mắm', 'bún riêu', 'bánh mì', 'bánh xèo', 'bánh tráng',
  'hải sản', 'lẩu', 'nướng', 'buffet', 'ẩm thực', 'food', 'restaurant',
];

const inferCategory = (name?: string, existingCategory?: string): string => {
  const n = (name || '').toLowerCase();

  if (LANDMARK_KEYWORDS_FE.some((kw) => n.includes(kw)) && existingCategory?.toLowerCase() === 'ẩm thực') {
    return 'Tham quan';
  }

  const matched = QUICK_DESTINATIONS.find((q) => {
    const qName = q.name.toLowerCase();
    return n.includes(qName) || qName.includes(n);
  });
  if (matched?.category) {
    return formatCategoryTitleCase(matched.category);
  }

  if (existingCategory && existingCategory !== 'TỰ NHẬP' && existingCategory.trim()) {
    return formatCategoryTitleCase(existingCategory);
  }
  if (!name) return 'Tham quan';

  if (SHOPPING_KEYWORDS_FE.some((kw) => n.includes(kw))) return 'Mua sắm';
  if (CAFE_KEYWORDS_FE.some((kw) => n.includes(kw))) return 'Cà phê';
  if (STAY_KEYWORDS_FE.some((kw) => n.includes(kw))) return 'Lưu trú';
  if (FOOD_KEYWORDS_FE.some((kw) => n.includes(kw))) return 'Ẩm thực';

  return 'Tham quan';
};

// ── Cờ cấu hình tính năng mở rộng ──
const ENABLE_REALTIME_COLLAB = true;    // Mở rộng 1: Lập lịch trình nhóm thời gian thực
const ENABLE_ROUTE_OPTIMIZATION = true; // Mở rộng 2: Tối ưu đường đi (TSP 2-Opt)
const ENABLE_CLONE_TRIP = true;         // Mở rộng 3: Sao chép lịch trình từ người dùng khác


// ─── Helpers định dạng ────────────────────────────────────────────────────────
const formatDateRange = (start?: string, end?: string): string => {
  if (!start) return '';
  const sParts = start.split('T')[0].split('-');
  const sStr = sParts.length === 3 ? `${sParts[2]}/${sParts[1]}` : start;
  if (!end) return sStr;
  const eParts = end.split('T')[0].split('-');
  const eStr = eParts.length === 3 ? `${eParts[2]}/${eParts[1]}/${eParts[0]}` : end;
  return `${sStr} - ${eStr}`;
};

const formatShortDate = (date?: string): string => {
  if (!date) return '';
  const parts = date.split('T')[0].split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : date;
};

const formatVnd = (amount?: number): string => {
  if (!amount) return '0 đ';
  return Number(amount).toLocaleString('vi-VN') + ' đ';
};

export default function TripDetailScreen({ route, navigation }: Props) {
  const { user } = useAuth();
  const currentTripId: string | undefined =
    route.params?.tripId ||
    route.params?.itineraryId;
  const isCreateMode: boolean = route.params?.mode === 'create';

  // ── State Chuyến đi ────────────────────────────────────────────────────────
  const [trip, setTrip] = useState<Trip | null>(null);
  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'SPLIT' | 'LIST' | 'MAP' | 'BUDGET'>('SPLIT');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isActionLoading, setIsActionLoading] = useState<boolean>(false);

  // ── State Định vị GPS & Dẫn đường (Mục 2 - Mở rộng 2) ───────────────────────
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);

  // ── State Modal Thêm / Sửa địa điểm ────────────────────────────────────────
  const [isAddModalVisible, setIsAddModalVisible] = useState<boolean>(false);
  const [editingActivity, setEditingActivity] = useState<TripActivity | null>(null);
  const [modalTab, setModalTab] = useState<'quick' | 'search' | 'custom'>('quick');
  const [destName, setDestName] = useState<string>('');
  const [destAddress, setDestAddress] = useState<string>('');
  const [destCategory, setDestCategory] = useState<string>('Tham quan');
  const [destCost, setDestCost] = useState<string>('');
  const [destLat, setDestLat] = useState<string>('');
  const [destLng, setDestLng] = useState<string>('');
  const [customPinCoord, setCustomPinCoord] = useState<{ latitude: number; longitude: number } | null>(null);
  const [isGeocodingLoading, setIsGeocodingLoading] = useState<boolean>(false);
  const [destStartTime, setDestStartTime] = useState<string>('09:00');
  const [destNote, setDestNote] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SearchDestination[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  // ── State Modal Nhật ký trải nghiệm (Mục 2.2) ───────────────────────────────
  const [isJournalModalVisible, setIsJournalModalVisible] = useState<boolean>(false);
  const [targetActivityForJournal, setTargetActivityForJournal] = useState<TripActivity | null>(null);
  const [journalText, setJournalText] = useState<string>('');
  const [journalImages, setJournalImages] = useState<string[]>([]);
  const [publishAsReview, setPublishAsReview] = useState<boolean>(false);
  const [journalRating, setJournalRating] = useState<number>(5);

  // ── State Modal Cộng tác nhóm (Mục 1.2) ─────────────────────────────────────
  const [isCollabModalVisible, setIsCollabModalVisible] = useState<boolean>(false);
  const [inviteEmail, setInviteEmail] = useState<string>('');
  const [inviteRole, setInviteRole] = useState<'EDITOR' | 'VIEWER'>('EDITOR');
  const [membersList, setMembersList] = useState<TripMember[]>([]);

  // ── State Modal Sao chép lịch trình kèm ngày khởi hành mới (Mục 1.4) ────────
  const [isCloneModalVisible, setIsCloneModalVisible] = useState<boolean>(false);
  const [cloneStartDateStr, setCloneStartDateStr] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  // ── State Quản lý Chi phí & Ngân sách (Mục 2.4) ─────────────────────────────
  const [budgetSummary, setBudgetSummary] = useState<BudgetSummary | null>(null);
  const [isExpenseModalVisible, setIsExpenseModalVisible] = useState<boolean>(false);
  const [expenseTitle, setExpenseTitle] = useState<string>('');
  const [expenseAmount, setExpenseAmount] = useState<string>('');
  const [expenseCategory, setExpenseCategory] = useState<string>('FOOD');
  const [expensePaidBy, setExpensePaidBy] = useState<string>('Tôi');
  const [selectedExpenseActivityId, setSelectedExpenseActivityId] = useState<string | null>(null);
  const [isEditBudgetModalVisible, setIsEditBudgetModalVisible] = useState<boolean>(false);
  const [newBudgetVal, setNewBudgetVal] = useState<string>('');

  // ── State Bình luận & Thảo luận phân cấp (Mục 5.1 & 5.3) ────────────────────
  const [commentsList, setCommentsList] = useState<TripComment[]>([]);
  const [commentInput, setCommentInput] = useState<string>('');
  const [replyToComment, setReplyToComment] = useState<TripComment | null>(null);

  const mapRef = useRef<MapView>(null);
  const miniMapRef = useRef<MapView>(null);
  const [miniMapDelta, setMiniMapDelta] = useState<{ latitudeDelta: number; longitudeDelta: number }>({
    latitudeDelta: 0.04,
    longitudeDelta: 0.04,
  });
  const searchTimerRef = useRef<any>(null);

  const focusMiniMapOnCoord = useCallback((lat: number, lng: number, zoomedIn = true) => {
    const delta = zoomedIn ? 0.004 : 0.04;
    setCustomPinCoord({ latitude: lat, longitude: lng });
    setDestLat(String(lat));
    setDestLng(String(lng));
    setMiniMapDelta({ latitudeDelta: delta, longitudeDelta: delta });
    setTimeout(() => {
      miniMapRef.current?.animateToRegion(
        {
          latitude: lat,
          longitude: lng,
          latitudeDelta: delta,
          longitudeDelta: delta,
        },
        450,
      );
    }, 150);
  }, []);

  // ── 1. Fetch dữ liệu chuyến đi, ngân sách & bình luận song song ─────────────
  const loadTrip = useCallback(async () => {
    if (!currentTripId) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      const [data, b, cmts] = await Promise.all([
        tripsApi.getTripById(currentTripId),
        tripsApi.getBudgetSummary(currentTripId).catch(() => null),
        tripsApi.getTripComments(currentTripId).catch(() => []),
      ]);
      setTrip(data);
      setMembersList(data.members || []);
      setCommentsList(cmts || []);
      if (b) {
        setBudgetSummary(b);
      }
    } catch (error: any) {
      console.warn('Lỗi tải dữ liệu:', error?.message);
      Alert.alert('Lỗi', 'Không thể tải thông tin chuyến đi.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [currentTripId]);

  useEffect(() => {
    loadTrip();
  }, [loadTrip]);

  const onRefresh = () => {
    setIsRefreshing(true);
    loadTrip();
  };

  // ── 2. Ngày đang chọn & Danh sách hoạt động ──────────────────────────────────
  const days: TripDay[] = useMemo(() => {
    if (!trip?.trip_days) return [];
    return [...trip.trip_days].sort((a, b) => a.day_number - b.day_number);
  }, [trip]);

  const currentDay: TripDay | undefined = useMemo(() => {
    if (days.length === 0) return undefined;
    return days.find((d) => d.day_number === selectedDayNumber) || days[0];
  }, [days, selectedDayNumber]);

  const activities: TripActivity[] = useMemo(() => {
    if (!currentDay?.trip_activities) return [];
    return [...currentDay.trip_activities].sort(
      (a, b) => (a.order_index ?? 0) - (b.order_index ?? 0),
    );
  }, [currentDay]);

  // Toàn bộ các hoạt động trong chuyến đi để gắn kết chi phí
  const allTripActivities = useMemo(() => {
    return days.flatMap((d) =>
      (d.trip_activities || []).map((act) => ({
        id: act.id,
        name: act.destinations?.name || 'Điểm hoạt động',
        dayNumber: d.day_number,
      }))
    );
  }, [days]);

  // Danh sách tọa độ hợp lệ để vẽ Polyline & Marker
  const routeCoordinates = useMemo(() => {
    return activities
      .filter((a) => {
        const lat = Number(a.destinations?.latitude);
        const lng = Number(a.destinations?.longitude);
        return !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0;
      })
      .map((a) => ({
        latitude: Number(a.destinations!.latitude),
        longitude: Number(a.destinations!.longitude),
      }));
  }, [activities]);

  // Căn chỉnh góc nhìn bản đồ
  useEffect(() => {
    if (routeCoordinates.length > 0 && mapRef.current && Platform.OS !== 'web') {
      setTimeout(() => {
        const coordsToFit = userLocation
          ? [...routeCoordinates, userLocation]
          : routeCoordinates;

        mapRef.current?.fitToCoordinates(coordsToFit, {
          edgePadding: { top: 50, right: 50, bottom: 50, left: 50 },
          animated: true,
        });
      }, 350);
    }
  }, [routeCoordinates, userLocation]);

  // ── 3. ĐỊNH VỊ GPS VÀ CHỈ ĐƯỜNG TIẾP THEO (Mục 2 - Mở rộng 2) ─────────────
  const handleLocateMe = async () => {
    try {
      setIsLocating(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Quyền truy cập', 'Vui lòng cấp quyền truy cập vị trí để sử dụng tính năng định vị.');
        return;
      }

      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const currentPos = {
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      };
      setUserLocation(currentPos);

      mapRef.current?.animateToRegion({
        latitude: currentPos.latitude,
        longitude: currentPos.longitude,
        latitudeDelta: 0.04,
        longitudeDelta: 0.04,
      }, 800);
    } catch (err: any) {
      Alert.alert('Lỗi định vị', 'Không thể xác định vị trí hiện tại của bạn.');
    } finally {
      setIsLocating(false);
    }
  };

  // Tìm địa điểm tiếp theo cần di chuyển đến
  const nextTargetActivity = useMemo(() => {
    return activities.find((a) => !a.is_completed) || activities[0];
  }, [activities]);

  const handleNavigateNext = () => {
    if (!nextTargetActivity || !nextTargetActivity.destinations) {
      Alert.alert('Thông báo', 'Không có địa điểm nào trong ngày để chỉ đường.');
      return;
    }

    const dest = nextTargetActivity.destinations;
    const lat = dest.latitude;
    const lng = dest.longitude;

    Alert.alert(
      'Chỉ đường đến điểm tiếp theo',
      `Điểm tiếp theo: "${dest.name}" (${nextTargetActivity.start_time || 'Chưa định giờ'}).\nBạn có muốn mở chỉ đường Google Maps chi tiết?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Mở Google Maps',
          onPress: () => {
            const url = userLocation
              ? `https://www.google.com/maps/dir/?api=1&origin=${userLocation.latitude},${userLocation.longitude}&destination=${lat},${lng}&travelmode=driving`
              : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
            Linking.openURL(url).catch(() => {
              Alert.alert('Lỗi', 'Không thể khởi chạy ứng dụng bản đồ trên thiết bị.');
            });
          },
        },
      ],
    );
  };

  // ── 4. CHECK-IN THỜI GIAN THỰC (Mục 2 - Chức năng chính) ────────────────────
  const handleToggleCheckIn = async (act: TripActivity) => {
    const isCurrentlyChecked = !!act.is_completed;
    const nowTimeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    // Mục 2.1: Kiểm tra khoảng cách GPS (d <= 500m = 0.5km) nếu đã bật định vị
    let isVerifiedGps = true;
    if (!isCurrentlyChecked && userLocation && act.destinations?.latitude && act.destinations?.longitude) {
      const R = 6371;
      const dLat = ((Number(act.destinations.latitude) - userLocation.latitude) * Math.PI) / 180;
      const dLng = ((Number(act.destinations.longitude) - userLocation.longitude) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((userLocation.latitude * Math.PI) / 180) *
          Math.cos((Number(act.destinations.latitude) * Math.PI) / 180) *
          Math.sin(dLng / 2) ** 2;
      const distKm = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      isVerifiedGps = distKm <= 0.5;
    }

    // Optimistic Update trên UI ngay lập tức
    setTrip((prev) => {
      if (!prev || !prev.trip_days) return prev;
      return {
        ...prev,
        trip_days: prev.trip_days.map((d) =>
          d.id === currentDay?.id
            ? {
                ...d,
                trip_activities: (d.trip_activities || []).map((a) =>
                  a.id === act.id
                    ? {
                        ...a,
                        is_completed: !isCurrentlyChecked,
                        is_verified_checkin: !isCurrentlyChecked ? isVerifiedGps : false,
                        checked_in_at: isCurrentlyChecked ? null : new Date().toISOString(),
                      }
                    : a,
                ),
              }
            : d,
        ),
      };
    });

    try {
      if (isCurrentlyChecked) {
        await tripsApi.cancelCheckIn(act.id);
      } else {
        await tripsApi.checkIn(act.id, isVerifiedGps);
        Alert.alert(
          isVerifiedGps ? 'Check-in thực địa thành công!' : 'Đã đánh dấu hoàn thành',
          `Đã ghi nhận mốc thời gian lúc ${nowTimeStr} tại "${act.destinations?.name}".`,
        );
      }
    } catch {
      Alert.alert('Lỗi', 'Không thể cập nhật trạng thái check-in.');
      loadTrip();
    }
  };

  // ── 5. VIẾT NHẬT KÝ TRẢI NGHIỆM ĐÍNH KÈM ẢNH (+ ĐĂNG REVIEW CÔNG KHAI - Mục 2.2) ──
  const handleOpenJournalModal = (act: TripActivity) => {
    setTargetActivityForJournal(act);
    setJournalText('');
    setJournalImages([]);
    setPublishAsReview(false);
    setJournalRating(5);
    setIsJournalModalVisible(true);
  };

  const handlePickJournalImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.5,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setJournalImages((prev) => [...prev, result.assets[0].uri]);
      }
    } catch {
      Alert.alert('Lỗi', 'Không thể chọn hình ảnh từ thư viện.');
    }
  };

  const handleSaveJournal = async () => {
    if (!targetActivityForJournal) return;
    if (!journalText.trim() && journalImages.length === 0) {
      Alert.alert('Thông báo', 'Vui lòng nhập cảm xúc hoặc chọn ít nhất 1 bức ảnh.');
      return;
    }

    const newJrn: TripJournal = {
      id: `jrn-${Date.now()}`,
      activity_id: targetActivityForJournal.id,
      content: journalText.trim(),
      media_urls: journalImages,
      created_at: new Date().toISOString(),
    };

    // Cập nhật state UI
    setTrip((prev) => {
      if (!prev || !prev.trip_days) return prev;
      return {
        ...prev,
        trip_days: prev.trip_days.map((d) =>
          d.id === currentDay?.id
            ? {
                ...d,
                trip_activities: (d.trip_activities || []).map((a) =>
                  a.id === targetActivityForJournal.id
                    ? { ...a, journals: [...(a.journals || []), newJrn] }
                    : a,
                ),
              }
            : d,
        ),
      };
    });

    setIsJournalModalVisible(false);

    try {
      await tripsApi.addJournal(targetActivityForJournal.id, {
        content: journalText.trim(),
        mediaUrls: journalImages,
        publishAsReview,
        rating: journalRating,
        placeName: targetActivityForJournal.destinations?.name || 'Điểm đến',
        category: targetActivityForJournal.destinations?.category || 'Tham quan',
      });
      Alert.alert(
        'Đã lưu nhật ký!',
        publishAsReview
          ? 'Cảm xúc đã được lưu vào dòng thời gian và đồng thời đăng làm Đánh giá công khai cho địa điểm này.'
          : 'Cảm xúc và hình ảnh đã được lưu vào dòng thời gian của địa điểm.',
      );
    } catch {
      Alert.alert('Lỗi', 'Không thể lưu nhật ký lên máy chủ.');
      loadTrip();
    }
  };

  // ── 6. SAO CHÉP LỊCH TRÌNH KÈM CHỌN NGÀY KHỞI HÀNH MỚI (Mục 1.4) ──────────
  const handleCloneTrip = () => {
    setIsCloneModalVisible(true);
  };

  const handleConfirmCloneTrip = async () => {
    if (!currentTripId) return;
    try {
      setIsActionLoading(true);
      setIsCloneModalVisible(false);
      const cloned = await tripsApi.cloneTrip(currentTripId, cloneStartDateStr.trim() || undefined);
      Alert.alert(
        'Sao chép thành công!',
        'Hệ thống đã tịnh tiến ngày tháng theo ngày khởi hành mới của bạn (mặc định ở chế độ Riêng tư).',
      );
      navigation.replace('TripDetail', { tripId: cloned.id, mode: 'create' });
    } catch {
      Alert.alert('Lỗi', 'Không thể sao chép lịch trình vào lúc này.');
    } finally {
      setIsActionLoading(false);
    }
  };

  // ── 7. LẬP LỊCH TRÌNH NHÓM (Mục 1.2) ───────────────────────────────────────
  const handleInviteMember = async () => {
    if (!inviteEmail.trim() || !inviteEmail.includes('@')) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }

    try {
      setIsActionLoading(true);
      if (!currentTripId) return;

      const updated = await tripsApi.inviteMember(currentTripId, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setMembersList(updated);
      setInviteEmail('');
      Alert.alert('Thành công', `Đã thêm thành viên ${inviteEmail} vào nhóm.`);
    } catch {
      Alert.alert('Lỗi', 'Không thể gửi lời mời tham gia nhóm.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleRemoveMember = (memId: string, email: string) => {
    Alert.alert('Xác nhận', `Xóa ${email} khỏi nhóm du lịch này?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          if (!currentTripId) return;
          try {
            const updated = await tripsApi.removeMember(currentTripId, memId);
            setMembersList(updated);
          } catch {
            Alert.alert('Lỗi', 'Không thể xóa thành viên.');
          }
        },
      },
    ]);
  };

  // ── 8. QUẢN LÝ VÀ GHI NHẬN CHI PHÍ (Mục 2.4 - có người chi trả paid_by) ────
  const handleSaveExpense = async () => {
    const amt = parseFloat(expenseAmount.replace(/[^0-9]/g, ''));
    if (!expenseTitle.trim() || isNaN(amt) || amt <= 0) {
      Alert.alert('Lỗi', 'Vui lòng nhập tên khoản chi và số tiền hợp lệ.');
      return;
    }

    try {
      setIsActionLoading(true);
      if (!currentTripId) return;

      const updated = await tripsApi.addExpense(currentTripId, {
        title: expenseTitle.trim(),
        amount: amt,
        category: expenseCategory,
        trip_item_id: selectedExpenseActivityId || undefined,
        paid_by: expensePaidBy || 'Tôi',
      });
      setBudgetSummary(updated);
      setIsExpenseModalVisible(false);
      setExpenseTitle('');
      setExpenseAmount('');
      setSelectedExpenseActivityId(null);
      Alert.alert('Đã ghi nhận', `Đã thêm khoản chi "${expenseTitle}" (${formatVnd(amt)}).`);
    } catch {
      Alert.alert('Lỗi', 'Không thể lưu khoản chi.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDeleteExpense = (expId: string, title: string) => {
    Alert.alert('Xác nhận xóa', `Xóa khoản chi "${title}"?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          if (!currentTripId) return;
          try {
            const updated = await tripsApi.deleteExpense(currentTripId, expId);
            setBudgetSummary(updated);
          } catch {
            Alert.alert('Lỗi', 'Không thể xóa khoản chi này.');
          }
        },
      },
    ]);
  };

  const handleUpdateBudget = async () => {
    const val = parseFloat(newBudgetVal.replace(/[^0-9]/g, ''));
    if (isNaN(val) || val <= 0) {
      Alert.alert('Lỗi', 'Vui lòng nhập ngân sách hợp lệ.');
      return;
    }

    try {
      setIsActionLoading(true);
      if (!currentTripId) return;

      const updated = await tripsApi.updateBudget(currentTripId, val);
      setBudgetSummary(updated);
      setIsEditBudgetModalVisible(false);
    } catch {
      Alert.alert('Lỗi', 'Không thể cập nhật ngân sách.');
    } finally {
      setIsActionLoading(false);
    }
  };

  // ── 8b. BÌNH LUẬN, PHẢN HỒI PHÂN CẤP & QUYỀN RIÊNG TƯ (Mục 5.1 & 5.3) ───────
  const handleCyclePrivacy = async () => {
    if (!currentTripId || !trip) return;
    const order: Array<'PUBLIC' | 'FRIENDS' | 'PRIVATE'> = ['PUBLIC', 'FRIENDS', 'PRIVATE'];
    const cur = trip.privacy || 'PUBLIC';
    const nextPrivacy = order[(order.indexOf(cur) + 1) % order.length];
    setTrip((prev) => (prev ? { ...prev, privacy: nextPrivacy } : prev));
    try {
      await tripsApi.updateTripMeta(currentTripId, { privacy: nextPrivacy });
    } catch {}
  };

  const handleSendComment = async () => {
    if (!currentTripId || !commentInput.trim()) return;
    try {
      const updated = await tripsApi.addTripComment(currentTripId, {
        content: commentInput.trim(),
        parent_comment_id: replyToComment?.id,
        user_name: user?.fullName || user?.email?.split('@')[0] || 'Du khách',
      });
      setCommentsList(updated);
      setCommentInput('');
      setReplyToComment(null);
    } catch {
      Alert.alert('Lỗi', 'Không thể gửi bình luận.');
    }
  };

  const handleToggleCommentLike = async (commentId: string) => {
    try {
      const updated = await tripsApi.toggleCommentLike(commentId);
      setCommentsList(updated);
    } catch {}
  };

  // ── 9. TỐI ƯU HÓA TUYẾN ĐƯỜNG (Mục 1.3: Giữ nguyên vị trí các điểm đã Ghim cố định) ──
  const handleOptimizeRoute = async () => {
    if (!currentDay || activities.length < 2) {
      Alert.alert('Thông báo', 'Cần ít nhất 2 địa điểm trong ngày để tối ưu hóa tuyến đường.');
      return;
    }

    const pinnedCount = activities.filter((a) => a.is_pinned).length;
    const confirmMsg =
      pinnedCount > 0
        ? `Giữ cố định ${pinnedCount} địa điểm đã ghim và tự động sắp xếp tối ưu quãng đường cho các địa điểm còn lại của Ngày ${selectedDayNumber}. Tiếp tục?`
        : `Tự động sắp xếp lại thứ tự các địa điểm để tối ưu quãng đường di chuyển cho Ngày ${selectedDayNumber}. Bạn có muốn tiếp tục?`;

    Alert.alert(
      'Tối ưu tuyến đường',
      confirmMsg,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Tối ưu ngay',
          onPress: async () => {
            try {
              setIsActionLoading(true);

              const startLat = userLocation?.latitude ?? Number(activities[0]?.destinations?.latitude || 0);
              const startLng = userLocation?.longitude ?? Number(activities[0]?.destinations?.longitude || 0);

              // Tách các điểm không bị ghim để sắp xếp bằng Nearest-Neighbor TSP
              const unpinnedPool = activities.filter((a) => !a.is_pinned);
              const sortedUnpinned: TripActivity[] = [];
              let curLat = startLat;
              let curLng = startLng;

              while (unpinnedPool.length > 0) {
                let nearestIdx = 0;
                let minDist = Infinity;

                unpinnedPool.forEach((u, uIdx) => {
                  const uLat = Number(u.destinations?.latitude || 0);
                  const uLng = Number(u.destinations?.longitude || 0);
                  const d = Math.hypot(curLat - uLat, curLng - uLng);
                  if (d < minDist) {
                    minDist = d;
                    nearestIdx = uIdx;
                  }
                });

                const nearest = unpinnedPool.splice(nearestIdx, 1)[0];
                sortedUnpinned.push(nearest);
                curLat = Number(nearest.destinations?.latitude || curLat);
                curLng = Number(nearest.destinations?.longitude || curLng);
              }

              // Ghép lại: Điểm nào có is_pinned giữ nguyên vị trí index cũ
              let unpinnedCursor = 0;
              const routeArr = activities.map((orig) => {
                if (orig.is_pinned) return orig;
                return sortedUnpinned[unpinnedCursor++];
              });

              const optimizedRoute = routeArr.map((a, i) => ({ ...a, order_index: i }));
              setTrip((prev) => {
                if (!prev || !prev.trip_days) return prev;
                return {
                  ...prev,
                  trip_days: prev.trip_days.map((d) =>
                    d.id === currentDay.id ? { ...d, trip_activities: optimizedRoute } : d,
                  ),
                };
              });

              await tripsApi.reorderActivities(currentDay.id, {
                activities: optimizedRoute.map((a, i) => ({ id: a.id, order_index: i })),
              });

              Alert.alert('Tối ưu hoàn tất!', 'Thứ tự di chuyển ngắn nhất cho các địa điểm đã được cập nhật thành công.');
            } catch {
              Alert.alert('Lỗi', 'Không thể tối ưu lộ trình lúc này.');
            } finally {
              setIsActionLoading(false);
            }
          },
        },
      ],
    );
  };

  // ── 10. KÉO THẢ & XÓA HOẠT ĐỘNG (Mục 1 - Chức năng chính) ──────────────────
  const handleDragEnd = async ({ data }: { data: TripActivity[] }) => {
    if (!currentDay) return;
    const reindexed = data.map((act, i) => ({ ...act, order_index: i }));

    setTrip((prev) => {
      if (!prev || !prev.trip_days) return prev;
      return {
        ...prev,
        trip_days: prev.trip_days.map((d) =>
          d.id === currentDay.id ? { ...d, trip_activities: reindexed } : d,
        ),
      };
    });

    try {
      await tripsApi.reorderActivities(currentDay.id, {
        activities: reindexed.map((a, i) => ({ id: a.id, order_index: i })),
      });
    } catch {
      Alert.alert('Lỗi', 'Không thể lưu thứ tự mới. Đang khôi phục...');
      loadTrip();
    }
  };

  // ── State sắp xếp hoạt động bằng kéo thả ───────────────────────────────
  const [orderedActivities, setOrderedActivities] = useState<TripActivity[]>(activities);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [scrollEnabled, setScrollEnabled] = useState<boolean>(true);
  const dragY = useRef(new Animated.Value(0)).current;
  const dragOffsetRef = useRef<number>(0);
  const itemHeights = useRef<Record<string, number>>({});
  const orderedRef = useRef<TripActivity[]>(activities);
  const handleDragEndRef = useRef(handleDragEnd);

  useEffect(() => {
    handleDragEndRef.current = handleDragEnd;
  });

  useEffect(() => {
    setOrderedActivities(activities);
    orderedRef.current = activities;
  }, [activities]);

  const draggingIdRef = useRef<string | null>(null);
  const longPressTimerRef = useRef<any>(null);
  const touchStartYRef = useRef<number>(0);

  const finishCardDrag = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (draggingIdRef.current) {
      draggingIdRef.current = null;
      Animated.spring(dragY, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 4,
      }).start(() => {
        setDraggingId(null);
        setScrollEnabled(true);
        dragY.setValue(0);
        dragOffsetRef.current = 0;
        handleDragEndRef.current({ data: orderedRef.current });
      });
    }
  }, [dragY]);

  const panRespondersRef = useRef<Record<string, any>>({});
  const getPanResponder = useCallback((actId: string) => {
    if (!panRespondersRef.current[actId]) {
      panRespondersRef.current[actId] = PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: () => draggingIdRef.current === actId,
        onMoveShouldSetPanResponderCapture: () => draggingIdRef.current === actId,
        onPanResponderTerminationRequest: () => draggingIdRef.current !== actId,
        onPanResponderGrant: () => {
          setScrollEnabled(false);
          setDraggingId(actId);
          dragY.setValue(0);
          dragOffsetRef.current = 0;
        },
        onPanResponderMove: (_, gesture) => {
          let currentList = [...orderedRef.current];
          let curIndex = currentList.findIndex((a) => a.id === actId);
          if (curIndex === -1) return;

          const curHeight = itemHeights.current[actId] || 130;

          // Kéo xuống qua các item bên dưới
          while (curIndex < currentList.length - 1) {
            const nextItem = currentList[curIndex + 1];
            const nextHeight = itemHeights.current[nextItem.id] || curHeight;
            const totalDy = gesture.dy - dragOffsetRef.current;
            if (totalDy > nextHeight * 0.5) {
              const temp = currentList[curIndex];
              currentList[curIndex] = nextItem;
              currentList[curIndex + 1] = temp;
              dragOffsetRef.current += nextHeight;
              curIndex++;
            } else {
              break;
            }
          }

          // Kéo lên qua các item bên trên
          while (curIndex > 0) {
            const prevItem = currentList[curIndex - 1];
            const prevHeight = itemHeights.current[prevItem.id] || curHeight;
            const totalDy = gesture.dy - dragOffsetRef.current;
            if (totalDy < -prevHeight * 0.5) {
              const temp = currentList[curIndex];
              currentList[curIndex] = prevItem;
              currentList[curIndex - 1] = temp;
              dragOffsetRef.current -= prevHeight;
              curIndex--;
            } else {
              break;
            }
          }

          if (currentList !== orderedRef.current) {
            orderedRef.current = currentList;
            setOrderedActivities(currentList);
          }

          dragY.setValue(gesture.dy - dragOffsetRef.current);
        },
        onPanResponderRelease: () => {
          finishCardDrag();
        },
        onPanResponderTerminate: () => {
          if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
          }
          draggingIdRef.current = null;
          setDraggingId(null);
          setScrollEnabled(true);
          dragY.setValue(0);
          dragOffsetRef.current = 0;
        },
      });
    }
    return panRespondersRef.current[actId];
  }, [dragY, finishCardDrag]);

  const handleDeleteActivity = (activityId: string, title: string) => {
    Alert.alert('Xác nhận xóa', `Bạn có chắc muốn xóa "${title}" khỏi ngày này?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          setTrip((prev) => {
            if (!prev || !prev.trip_days) return prev;
            return {
              ...prev,
              trip_days: prev.trip_days.map((d) =>
                d.id === currentDay?.id
                  ? {
                      ...d,
                      trip_activities: (d.trip_activities || [])
                        .filter((a) => a.id !== activityId)
                        .map((a, i) => ({ ...a, order_index: i })),
                    }
                  : d,
              ),
            };
          });

          try {
            setIsActionLoading(true);
            await tripsApi.deleteActivity(activityId);
          } catch {
            Alert.alert('Lỗi', 'Không thể xóa địa điểm này.');
            loadTrip();
          } finally {
            setIsActionLoading(false);
          }
        },
      },
    ]);
  };

  // ── 11. THÊM / SỬA ĐỊA ĐIỂM (MODAL) ──────────────────────────────────────────
  const handleOpenAddModal = () => {
    setEditingActivity(null);
    setModalTab('quick');
    setDestName('');
    setDestAddress('');
    setDestCategory('Tham quan');
    setDestCost('');
    setDestStartTime('09:00');
    setDestNote('');
    setSearchQuery('');
    setSearchResults([]);
    const initialCoord =
      routeCoordinates.length > 0
        ? routeCoordinates[routeCoordinates.length - 1]
        : { latitude: 16.0612, longitude: 108.2235 };
    focusMiniMapOnCoord(initialCoord.latitude, initialCoord.longitude, false);
    setIsAddModalVisible(true);
  };

  const handleOpenEditModal = (act: TripActivity) => {
    const dest = act.destinations;
    const lat = dest?.latitude ? Number(dest.latitude) : 16.0612;
    const lng = dest?.longitude ? Number(dest.longitude) : 108.2235;
    setEditingActivity(act);
    setModalTab('custom');
    setDestName(dest?.name || '');
    setDestAddress(dest?.address || '');
    setDestCategory(formatCategoryTitleCase(dest?.category || inferCategory(dest?.name)));
    setDestCost(act.cost ? String(act.cost) : '');
    focusMiniMapOnCoord(lat, lng, true);
    setDestStartTime(act.start_time?.slice(0, 5) || '09:00');
    setDestNote(act.note || '');
    setIsAddModalVisible(true);
  };

  const handleSelectQuickDest = (item: typeof QUICK_DESTINATIONS[0]) => {
    setDestName(item.name);
    setDestAddress(item.address);
    setDestCategory(formatCategoryTitleCase(item.category));
    setDestCost('');
    focusMiniMapOnCoord(item.lat, item.lng, true);
    setModalTab('custom');
  };

  const handleSearchChange = (text: string) => {
    setSearchQuery(text);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!text.trim()) {
      setSearchResults([]);
      return;
    }
    searchTimerRef.current = setTimeout(async () => {
      try {
        setIsSearching(true);
        const res = await tripsApi.searchDestinations(text.trim());
        setSearchResults(res || []);
      } catch {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);
  };

  const handleSelectSearchResult = (item: SearchDestination) => {
    setDestName(item.name);
    setDestAddress(item.address || '');
    setDestCategory(inferCategory(item.name, item.category));
    focusMiniMapOnCoord(item.latitude, item.longitude, true);
    setModalTab('custom');
  };

  // ── HÀM ĐỊNH VỊ TỌA ĐỘ THÔNG MINH ĐA TẦNG (Smart POI Geocoding) ──────────────
  const resolveCoordinatesSmartly = async (
    name: string,
    address: string,
    presetLat?: number,
    presetLng?: number,
  ): Promise<{ lat: number; lng: number }> => {
    // Nếu đã có sẵn tọa độ hợp lệ (từ chọn CSDL hoặc người dùng chọn trên bản đồ)
    if (presetLat && presetLng && !isNaN(presetLat) && !isNaN(presetLng) && presetLat !== 0 && presetLng !== 0) {
      return { lat: presetLat, lng: presetLng };
    }

    const cleanName = name.trim();
    const cleanAddr = address.trim();
    const norm = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd');

    const nameNorm = norm(cleanName);
    const addrNorm = norm(cleanAddr);

    // Tầng 1: So khớp tức thì với cơ sở dữ liệu địa danh du lịch nổi tiếng (Local POI)
    const localMatch = QUICK_DESTINATIONS.find((q) => {
      const qNorm = norm(q.name);
      const qAddr = norm(q.address || '');
      return (
        nameNorm.includes(qNorm) ||
        qNorm.includes(nameNorm) ||
        (nameNorm.includes('suoi mo') && qNorm.includes('suoi mo')) ||
        (addrNorm.includes('ha nha') && qAddr.includes('ha nha')) ||
        (nameNorm.includes('ha nha') && qNorm.includes('ha nha')) ||
        (nameNorm.includes('ba na') && qNorm.includes('ba na')) ||
        (addrNorm.includes('ba na') && qNorm.includes('ba na')) ||
        (nameNorm.includes('son tra') && qNorm.includes('son tra')) ||
        (nameNorm.includes('ngu hanh son') && qNorm.includes('ngu hanh son')) ||
        (nameNorm.includes('my khe') && qNorm.includes('my khe')) ||
        (nameNorm.includes('hoi an') && qNorm.includes('hoi an')) ||
        (nameNorm.includes('hai van') && qNorm.includes('hai van')) ||
        (nameNorm.includes('cau rong') && qNorm.includes('cau rong')) ||
        (nameNorm.includes('cho han') && qNorm.includes('cho han')) ||
        (nameNorm.includes('xuan huong') && qNorm.includes('xuan huong')) ||
        (nameNorm.includes('cho dem da lat') && qNorm.includes('cho dem da lat')) ||
        (nameNorm.includes('lam vien') && qNorm.includes('lam vien'))
      );
    });

    if (localMatch) {
      return { lat: localMatch.lat, lng: localMatch.lng };
    }

    // Tầng 2: Tìm kiếm địa danh thông minh qua OpenStreetMap / Photon có lọc từ khóa
    const stopWords = new Set([
      'tp', 'thanh', 'pho', 'tinh', 'quan', 'huyen', 'xa', 'phuong', 'thi', 'tran',
      'duong', 'so', 'nha', 'khu', 'du', 'lich', 'diem', 'den', 'viet', 'nam', 'vn'
    ]);
    const nameKeywords = nameNorm.split(/[\s,.-]+/).filter((w) => w.length >= 2 && !stopWords.has(w));
    const addrKeywords = addrNorm.split(/[\s,.-]+/).filter((w) => w.length >= 2 && !stopWords.has(w));
    const allKeywords = [...new Set([...nameKeywords, ...addrKeywords])];

    const searchQueries: string[] = [];
    if (cleanAddr) searchQueries.push(cleanAddr);
    if (cleanName && cleanAddr) searchQueries.push(`${cleanName} ${cleanAddr}`);
    if (cleanName) {
      searchQueries.push(`${cleanName} Đà Nẵng`);
      searchQueries.push(cleanName);
    }
    if (cleanAddr.includes(',')) {
      searchQueries.push(cleanAddr.split(',')[0].trim());
    }

    for (const q of searchQueries) {
      try {
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=5`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (data && data.features && data.features.length > 0) {
            for (const f of data.features) {
              const p = f.properties || {};
              const featureText = norm(`${p.name || ''} ${p.street || ''} ${p.locality || ''} ${p.district || ''} ${p.city || ''}`);
              const isRelevant = allKeywords.some((kw) => featureText.includes(kw));
              const coords = f.geometry?.coordinates;
              if (isRelevant && coords && coords.length >= 2 && !isNaN(coords[1]) && !isNaN(coords[0])) {
                return { lat: coords[1], lng: coords[0] };
              }
            }
          }
        }
      } catch {
        // Tiếp tục thử query kế tiếp
      }
    }

    // Tầng 3: Sử dụng Expo Native Geocoder
    for (const q of searchQueries) {
      try {
        const nativeResults = await Location.geocodeAsync(q);
        if (nativeResults && nativeResults.length > 0) {
          const item = nativeResults[0];
          if (!isNaN(item.latitude) && !isNaN(item.longitude)) {
            return { lat: item.latitude, lng: item.longitude };
          }
        }
      } catch {
        // Tiếp tục
      }
    }

    // Tầng 4: Vị trí kề cận điểm trước hoặc tâm chuyến đi
    if (routeCoordinates.length > 0) {
      const last = routeCoordinates[routeCoordinates.length - 1];
      return { lat: last.latitude + 0.005, lng: last.longitude + 0.005 };
    }
    return { lat: 16.0612, lng: 108.2235 };
  };

  const handleGeocodeCurrentInput = async () => {
    if (!destName.trim() && !destAddress.trim()) {
      Alert.alert('Thông báo', 'Vui lòng nhập tên địa điểm hoặc địa chỉ để định vị.');
      return;
    }
    try {
      setIsGeocodingLoading(true);
      const res = await resolveCoordinatesSmartly(destName, destAddress);
      focusMiniMapOnCoord(res.lat, res.lng, true);
    } finally {
      setIsGeocodingLoading(false);
    }
  };

  const handleUseCurrentLocationForPin = async () => {
    try {
      setIsGeocodingLoading(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Quyền truy cập vị trí', 'Vui lòng cấp quyền truy cập vị trí trên thiết bị.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      focusMiniMapOnCoord(loc.coords.latitude, loc.coords.longitude, true);
    } catch {
      Alert.alert('Lỗi', 'Không thể lấy vị trí hiện tại.');
    } finally {
      setIsGeocodingLoading(false);
    }
  };

  const handleConfirmAddActivity = async () => {
    if (!currentDay) return;
    if (!destName.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên địa điểm.');
      return;
    }

    try {
      setIsActionLoading(true);

      const parsedLat = customPinCoord ? customPinCoord.latitude : parseFloat(destLat);
      const parsedLng = customPinCoord ? customPinCoord.longitude : parseFloat(destLng);

      const { lat, lng } = await resolveCoordinatesSmartly(
        destName,
        destAddress,
        isNaN(parsedLat) ? undefined : parsedLat,
        isNaN(parsedLng) ? undefined : parsedLng,
      );

      if (!currentTripId) return;

      const rawCost = destCost.replace(/[^0-9]/g, '');
      const parsedCost = rawCost ? parseFloat(rawCost) : undefined;
      const payload = {
        custom_destination: {
          name: destName.trim(),
          address: destAddress.trim() || undefined,
          latitude: lat,
          longitude: lng,
          category: formatCategoryTitleCase(destCategory),
        },
        start_time: destStartTime,
        note: destNote.trim() || undefined,
        cost: isNaN(parsedCost as number) ? undefined : parsedCost,
      };

      if (editingActivity) {
        await tripsApi.updateActivity(editingActivity.id, payload);
      } else {
        await tripsApi.addActivity(currentDay.id, payload);
      }

      setIsAddModalVisible(false);
      setEditingActivity(null);
      setDestCost('');
      await loadTrip();
    } catch {
      Alert.alert('Lỗi', editingActivity ? 'Không thể cập nhật địa điểm.' : 'Không thể thêm địa điểm vào lịch trình.');
    } finally {
      setIsActionLoading(false);
    }
  };

  // ── 12. HOÀN TẤT LỊCH TRÌNH ────────────────────────────────────────────────
  const handleFinishTrip = () => {
    const emptyDays = days.filter(
      (d) => !d.trip_activities || d.trip_activities.length === 0,
    );

    if (emptyDays.length > 0) {
      const emptyDayNames = emptyDays.map((d) => `Ngày ${d.day_number}`).join(', ');
      Alert.alert(
        'Lịch trình chưa hoàn thiện',
        `Chuyến đi còn ${emptyDayNames} chưa có địa điểm nào.\nVui lòng thêm ít nhất 1 địa điểm cho mỗi ngày để hoàn thiện!`,
        [
          {
            text: 'Bổ sung ngay',
            onPress: () => setSelectedDayNumber(emptyDays[0].day_number),
          },
        ],
      );
      return;
    }

    Alert.alert(
      'Hoàn tất lịch trình!',
      `Chuyến đi "${trip?.title}" đã được ghi nhận thành công vào hồ sơ cá nhân.`,
      [
        { text: 'Về Trang chủ', onPress: () => navigation.navigate('Home') },
        { text: 'Ở lại xem', style: 'cancel' },
      ],
    );
  };

  // ─────────────────────────────────────────────────────────────────────────
  // LOADING STATE
  // ─────────────────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <StatusBar barStyle="dark-content" />
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={styles.loadingText}>Đang tải lịch trình chi tiết...</Text>
      </SafeAreaView>
    );
  }

  if (!trip) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <StatusBar barStyle="dark-content" />
        <Text style={styles.errorText}>Không tìm thấy thông tin chuyến đi.</Text>
        <TouchableOpacity style={styles.backBtnPrimary} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnPrimaryText}>Quay lại</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const initialRegion = {
    latitude: routeCoordinates[0]?.latitude || 16.0612,
    longitude: routeCoordinates[0]?.longitude || 108.2235,
    latitudeDelta: 0.08,
    longitudeDelta: 0.08,
  };

  const totalActivitiesCount = days.reduce(
    (sum, d) => sum + (d.trip_activities?.length || 0),
    0,
  );

  const completedActivitiesCount = activities.filter((a) => a.is_completed).length;
  const isReadOnly = trip?.my_role === 'VIEWER';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.container}>
        {/* ── 1. HEADER CHUYẾN ĐI & ACTION TOOLBAR ──────────────────────── */}
        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            <TouchableOpacity
              style={styles.headerBackBtn}
              onPress={() => navigation.goBack()}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <MaterialIcons name="arrow-back" size={24} color="#1e293b" />
            </TouchableOpacity>

            <View style={styles.headerTitleBox}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {trip.title}
              </Text>
              <Text style={styles.headerSubtitle}>
                {formatDateRange(trip.start_date, trip.end_date)} • {days.length} Ngày ({totalActivitiesCount} Điểm)
              </Text>
            </View>

            {/* Nút Quyền riêng tư (Mục 5.1), Sao chép (Mục 1.4) & Nhóm (Mục 1.2) */}
            <View style={styles.headerRightActions}>
              {!isReadOnly && (
                <TouchableOpacity
                  style={styles.headerIconBtn}
                  onPress={handleCyclePrivacy}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialIcons
                    name={
                      trip.privacy === 'PRIVATE'
                        ? 'lock'
                        : trip.privacy === 'FRIENDS'
                          ? 'group'
                          : 'public'
                    }
                    size={17}
                    color="#2563eb"
                  />
                </TouchableOpacity>
              )}
              {ENABLE_CLONE_TRIP && (
                <TouchableOpacity
                  style={styles.headerIconBtn}
                  onPress={handleCloneTrip}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialIcons name="content-copy" size={17} color="#475569" />
                </TouchableOpacity>
              )}
              {ENABLE_REALTIME_COLLAB && (
                <TouchableOpacity
                  style={styles.headerCollabBtn}
                  onPress={() => setIsCollabModalVisible(true)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <MaterialIcons name="group" size={14} color="#2563eb" />
                    <Text style={styles.headerCollabText}>Nhóm ({membersList.length})</Text>
                  </View>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Action toolbar: 4 Chế độ xem & Tối ưu AI */}
          <View style={styles.actionToolbar}>
            <View style={styles.viewModeToggle}>
              <TouchableOpacity
                style={[styles.viewModeBtn, viewMode === 'SPLIT' && styles.viewModeActive]}
                onPress={() => setViewMode('SPLIT')}
              >
                <Text style={[styles.viewModeText, viewMode === 'SPLIT' && styles.viewModeTextActive]}>Cả hai</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.viewModeBtn, viewMode === 'LIST' && styles.viewModeActive]}
                onPress={() => setViewMode('LIST')}
              >
                <Text style={[styles.viewModeText, viewMode === 'LIST' && styles.viewModeTextActive]}>DS</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.viewModeBtn, viewMode === 'MAP' && styles.viewModeActive]}
                onPress={() => setViewMode('MAP')}
              >
                <Text style={[styles.viewModeText, viewMode === 'MAP' && styles.viewModeTextActive]}>Bản đồ</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.viewModeBtn, viewMode === 'BUDGET' && styles.viewModeActive, { flex: 1.4 }]}
                onPress={() => setViewMode('BUDGET')}
              >
                <Text
                  style={[styles.viewModeText, viewMode === 'BUDGET' && styles.viewModeTextActive, { fontSize: 10 }]}
                  numberOfLines={1}
                >
                  Ngân sách & Chi phí
                </Text>
              </TouchableOpacity>
            </View>

            {ENABLE_ROUTE_OPTIMIZATION && !isReadOnly && (
              <TouchableOpacity
                style={styles.optimizeBtn}
                onPress={handleOptimizeRoute}
                disabled={isActionLoading}
                activeOpacity={0.85}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <MaterialIcons name="auto-fix-high" size={13} color="#ffffff" />
                  <Text style={styles.optimizeBtnText}>Tối ưu đường đi</Text>
                </View>
              </TouchableOpacity>
            )}
          </View>

          {isReadOnly && (
            <View style={styles.viewerBanner}>
              <MaterialIcons name="visibility" size={15} color="#b45309" />
              <Text style={styles.viewerBannerText} numberOfLines={2}>
                Chế độ Chỉ xem (Viewer) — Không thể thay đổi lịch trình gốc.
              </Text>
              {ENABLE_CLONE_TRIP && (
                <TouchableOpacity style={styles.viewerCloneChip} onPress={handleCloneTrip}>
                  <Text style={styles.viewerCloneChipText}>Sao chép</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* ── 2. DAY SELECTOR & LỘ TRÌNH STATS BANNER ────────────────────── */}
        {viewMode !== 'BUDGET' && (
          <View style={styles.daySelectorContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayScroll}>
              {days.map((dp) => {
                const isSelected = dp.day_number === selectedDayNumber;
                const count = dp.trip_activities?.length || 0;
                const dateStr = formatShortDate(dp.date);

                return (
                  <TouchableOpacity
                    key={dp.id}
                    style={[styles.dayTab, isSelected && styles.dayTabActive]}
                    onPress={() => setSelectedDayNumber(dp.day_number)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.dayTabNum, isSelected && styles.dayTabTextActive]}>
                      Ngày {dp.day_number}
                    </Text>
                    <Text style={[styles.dayTabDate, isSelected && styles.dayTabTextActive]}>
                      {dateStr ? `${dateStr} ` : ''}({count})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Banner tiến độ check-in & chỉ đường */}
            <View style={styles.dayStatsBanner}>
              <View style={styles.statsBadgeRow}>
                {!isCreateMode && (
                  <View style={[styles.statBadge, { backgroundColor: '#dcfce7' }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <MaterialIcons name="check-circle" size={13} color="#15803d" />
                      <Text style={[styles.statBadgeText, { color: '#15803d' }]}>
                        Check-in: {completedActivitiesCount}/{activities.length}
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              {/* Nút GPS & Chỉ đường tiếp theo */}
              <View style={styles.gpsActionsRow}>
                <TouchableOpacity
                  style={[styles.gpsBtn, isLocating && { opacity: 0.6 }]}
                  onPress={handleLocateMe}
                  disabled={isLocating}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <MaterialIcons name="my-location" size={13} color="#0369a1" />
                    <Text style={styles.gpsBtnText}>Vị trí của tôi</Text>
                  </View>
                </TouchableOpacity>
                {!isCreateMode && (
                  <TouchableOpacity
                    style={styles.navNextBtn}
                    onPress={handleNavigateNext}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <MaterialIcons name="navigation" size={13} color="#c2410c" />
                      <Text style={styles.navNextBtnText}>Chỉ đường tiếp theo</Text>
                    </View>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        )}

        {/* ── 3. NỘI DUNG CHÍNH (BẢN ĐỒ / TIMELINE / CHI PHÍ) ───────────── */}
        <View style={styles.contentBody}>
          {/* ── VIEW CHI PHÍ & NGÂN SÁCH (Mục 2 - Mở rộng 3) ── */}
          {viewMode === 'BUDGET' ? (
            <ScrollView style={styles.budgetScroll} contentContainerStyle={{ padding: 16 }}>
              {/* 1. CẢNH BÁO VƯỢT NGƯỠNG HOẶC TIỆM CẬN (Mục 2 - Mở rộng 3: Bước 4) */}
              {(budgetSummary?.is_over_budget || (budgetSummary?.percentage_used || 0) > 100) ? (
                <View style={styles.alertBannerDanger}>
                  <MaterialIcons name="error" size={26} color="#dc2626" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.alertBannerDangerTitle}>CẢNH BÁO: VƯỢT QUÁ NGÂN SÁCH DỰ KIẾN!</Text>
                    <Text style={styles.alertBannerDangerDesc}>
                      Tổng chi thực tế ({formatVnd(budgetSummary?.total_spent)}) đã vượt ngân sách ban đầu ({formatVnd(budgetSummary?.estimated_budget)}) khoảng {formatVnd(Math.abs(budgetSummary?.remaining || 0))} ({budgetSummary?.percentage_used}%). Vui lòng tiết chế các hoạt động phát sinh tiếp theo!
                    </Text>
                  </View>
                </View>
              ) : (budgetSummary?.percentage_used || 0) >= 80 ? (
                <View style={styles.alertBannerWarning}>
                  <MaterialIcons name="warning" size={24} color="#d97706" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.alertBannerWarningTitle}>CẢNH BÁO TIỆM CẬN NGÂN SÁCH</Text>
                    <Text style={styles.alertBannerWarningDesc}>
                      Bạn đã sử dụng {budgetSummary?.percentage_used}% tổng ngân sách. Số tiền còn lại là {formatVnd(budgetSummary?.remaining)}.
                    </Text>
                  </View>
                </View>
              ) : (budgetSummary?.estimated_budget || 0) > 0 ? (
                <View style={styles.alertBannerGood}>
                  <MaterialIcons name="check-circle" size={18} color="#16a34a" />
                  <Text style={styles.alertBannerGoodDesc}>
                    Chi tiêu an toàn ({budgetSummary?.percentage_used || 0}%). Còn khả dụng {formatVnd(budgetSummary?.remaining)}.
                  </Text>
                </View>
              ) : null}

              {/* 2. THẺ TỔNG QUAN NGÂN SÁCH CHUYẾN ĐI (Bước 2) */}
              <View style={styles.budgetCard}>
                <View style={styles.budgetCardTop}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialIcons name="account-balance-wallet" size={18} color="#0f172a" />
                    <Text style={styles.budgetCardTitle}>Tổng quan Ngân sách Chuyến đi</Text>
                  </View>
                  {!isReadOnly && (
                    <TouchableOpacity
                      onPress={() => {
                        setNewBudgetVal(String(budgetSummary?.estimated_budget || 5000000));
                        setIsEditBudgetModalVisible(true);
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <MaterialIcons name="edit" size={13} color="#2563eb" />
                        <Text style={styles.budgetEditLink}>
                          {(budgetSummary?.estimated_budget || 0) > 0 ? 'Sửa mức dự kiến' : 'Thiết lập ban đầu'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.budgetFiguresRow}>
                  <View style={styles.budgetFig}>
                    <Text style={styles.budgetFigLabel}>Dự kiến ban đầu</Text>
                    <Text style={styles.budgetFigVal}>{formatVnd(budgetSummary?.estimated_budget)}</Text>
                  </View>
                  <View style={styles.budgetFig}>
                    <Text style={styles.budgetFigLabel}>Thực tế đã chi</Text>
                    <Text style={[styles.budgetFigVal, { color: (budgetSummary?.percentage_used || 0) > 100 ? '#dc2626' : '#ea580c' }]}>
                      {formatVnd(budgetSummary?.total_spent)}
                    </Text>
                  </View>
                  <View style={styles.budgetFig}>
                    <Text style={styles.budgetFigLabel}>Còn lại</Text>
                    <Text
                      style={[
                        styles.budgetFigVal,
                        { color: (budgetSummary?.remaining || 0) < 0 ? '#dc2626' : '#16a34a' },
                      ]}
                    >
                      {formatVnd(budgetSummary?.remaining)}
                    </Text>
                  </View>
                </View>

                {/* Progress bar */}
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressBar,
                      {
                        width: `${Math.min(budgetSummary?.percentage_used || 0, 100)}%`,
                        backgroundColor: (budgetSummary?.percentage_used || 0) > 100 ? '#ef4444' : (budgetSummary?.percentage_used || 0) >= 80 ? '#f59e0b' : '#2563eb',
                      },
                    ]}
                  />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <Text style={[styles.progressPercentText, (budgetSummary?.percentage_used || 0) > 100 && { color: '#dc2626', fontWeight: 'bold' }]}>
                    Đã sử dụng {budgetSummary?.percentage_used || 0}% ngân sách
                    {(budgetSummary?.percentage_used || 0) > 100 ? ' • ĐÃ VƯỢT NGƯỠNG' : ''}
                  </Text>
                </View>
              </View>

              {/* 3. BIỂU ĐỒ SO SÁNH NGÂN SÁCH VS THỰC TẾ (Bước 4) */}
              <View style={styles.chartCard}>
                <View style={styles.chartHeaderRow}>
                  <MaterialIcons name="bar-chart" size={18} color="#2563eb" />
                  <Text style={styles.chartTitle}>Biểu đồ so sánh Ngân sách & Thực tế</Text>
                </View>

                <View style={styles.chartBody}>
                  {(() => {
                    const est = budgetSummary?.estimated_budget || 0;
                    const spent = budgetSummary?.total_spent || 0;
                    const maxVal = Math.max(est, spent, 1);
                    const estHeightPct = est > 0 ? Math.max(12, Math.round((est / maxVal) * 100)) : 10;
                    const spentHeightPct = spent > 0 ? Math.max(12, Math.round((spent / maxVal) * 100)) : 8;
                    const isOver = (budgetSummary?.percentage_used || 0) > 100;

                    return (
                      <View style={styles.chartBarsContainer}>
                        {/* Cột Ngân sách dự kiến */}
                        <View style={styles.chartBarCol}>
                          <Text style={styles.chartBarValText} numberOfLines={1}>
                            {formatVnd(est)}
                          </Text>
                          <View style={styles.barTrack}>
                            <View style={[styles.barFillEstimated, { height: `${estHeightPct}%` }]} />
                          </View>
                          <Text style={styles.chartBarLabel}>Dự kiến</Text>
                        </View>

                        {/* Cột Thực tế phát sinh */}
                        <View style={styles.chartBarCol}>
                          <Text
                            style={[
                              styles.chartBarValText,
                              isOver ? { color: '#dc2626' } : { color: '#16a34a' },
                            ]}
                            numberOfLines={1}
                          >
                            {formatVnd(spent)}
                          </Text>
                          <View style={styles.barTrack}>
                            <View
                              style={[
                                styles.barFillSpent,
                                isOver && { backgroundColor: '#ef4444' },
                                { height: `${spentHeightPct}%` },
                              ]}
                            />
                          </View>
                          <Text
                            style={[
                              styles.chartBarLabel,
                              isOver && { color: '#dc2626', fontWeight: 'bold' },
                            ]}
                          >
                            Thực tế ({budgetSummary?.percentage_used || 0}%)
                          </Text>
                        </View>
                      </View>
                    );
                  })()}

                  <View style={styles.chartBaseline} />

                  <View style={styles.chartLegendRow}>
                    <View style={styles.chartLegendItem}>
                      <View style={[styles.chartLegendDot, { backgroundColor: '#3b82f6' }]} />
                      <Text style={styles.chartLegendText}>Ngân sách ban đầu</Text>
                    </View>
                    <View style={styles.chartLegendItem}>
                      <View
                        style={[
                          styles.chartLegendDot,
                          {
                            backgroundColor:
                              (budgetSummary?.percentage_used || 0) > 100 ? '#ef4444' : '#10b981',
                          },
                        ]}
                      />
                      <Text style={styles.chartLegendText}>
                        {(budgetSummary?.percentage_used || 0) > 100 ? 'Thực tế (Vượt)' : 'Thực tế (Hợp lệ)'}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* 4. PHÂN LOẠI CHI PHÍ THEO DANH MỤC */}
              <View style={styles.categoryCard}>
                <View style={styles.chartHeaderRow}>
                  <MaterialIcons name="pie-chart" size={17} color="#2563eb" />
                  <Text style={styles.chartTitle}>Cơ cấu chi phí theo danh mục</Text>
                </View>
                <View style={styles.categoryPillsRow}>
                  {EXPENSE_CATEGORIES.map((cat) => {
                    const spent = budgetSummary?.by_category?.[cat.key] || 0;
                    const totalSpent = budgetSummary?.total_spent || 0;
                    const pct = totalSpent > 0 ? Math.round((spent / totalSpent) * 100) : 0;

                    return (
                      <View key={cat.key} style={styles.categoryPillItem}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <MaterialIcons name={cat.icon} size={14} color="#64748b" style={{ marginRight: 4 }} />
                            <Text style={styles.categoryPillLabel}>{cat.label}</Text>
                          </View>
                          <Text style={styles.categoryPillPct}>{pct}%</Text>
                        </View>
                        <Text style={styles.categoryPillAmount}>{formatVnd(spent)}</Text>
                        <View style={styles.catMiniProgressTrack}>
                          <View style={[styles.catMiniProgressBar, { width: `${pct}%` }]} />
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* 5. DANH SÁCH CHI TIẾT CÁC KHOẢN CHI (Bước 3) */}
              <View style={styles.expenseListHeaderRow}>
                <Text style={styles.expenseSectionHeader}>Chi tiết các khoản chi ({budgetSummary?.expenses?.length || 0})</Text>
                {!isReadOnly && (
                  <TouchableOpacity
                    style={styles.addExpenseBtn}
                    onPress={() => {
                      setSelectedExpenseActivityId(null);
                      setIsExpenseModalVisible(true);
                    }}
                  >
                    <Text style={styles.addExpenseBtnText}>+ Thêm khoản chi</Text>
                  </TouchableOpacity>
                )}
              </View>

              {(!budgetSummary?.expenses || budgetSummary.expenses.length === 0) ? (
                <View style={styles.emptyExpenseBox}>
                  <MaterialIcons name="receipt-long" size={36} color="#94a3b8" />
                  <Text style={styles.emptyExpenseTitle}>Chưa có khoản chi nào được ghi nhận</Text>
                  <Text style={styles.emptyExpenseSub}>Bấm "+ Thêm khoản chi" khi phát sinh tiền ăn uống, xe cộ, vé tham quan.</Text>
                </View>
              ) : (
                budgetSummary.expenses.map((exp) => (
                  <View key={exp.id} style={styles.expenseItemRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.expenseItemTitle}>{exp.title}</Text>
                      <Text style={styles.expenseItemSub}>
                        {EXPENSE_CATEGORIES.find((c) => c.key === exp.category)?.label || 'Khác'} • Người chi: {exp.paid_by || 'Tôi'} • {new Date(exp.created_at).toLocaleDateString('vi-VN')}
                      </Text>
                      {/* Gắn kết địa điểm (Mục 2 - Mở rộng 3: Bước 3) */}
                      {!!exp.activity_name && (
                        <View style={styles.expenseLinkedBadge}>
                          <MaterialIcons name="place" size={11} color="#2563eb" />
                          <Text style={styles.expenseLinkedText} numberOfLines={1}>
                            {exp.activity_name}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.expenseItemAmount}>- {formatVnd(exp.amount)}</Text>
                    {!isReadOnly && (
                      <TouchableOpacity
                        style={styles.deleteExpenseBtn}
                        onPress={() => handleDeleteExpense(exp.id, exp.title)}
                      >
                        <MaterialIcons name="close" size={16} color="#94a3b8" />
                      </TouchableOpacity>
                    )}
                  </View>
                ))
              )}

              <View style={{ height: 40 }} />
            </ScrollView>
          ) : (
            <>
              {/* ── BẢN ĐỒ MAPVIEW ── */}
              {viewMode !== 'LIST' && (
                <View style={[styles.mapContainer, viewMode === 'MAP' ? styles.mapFull : styles.mapSplit]}>
                  {Platform.OS === 'web' ? (
                    <View style={styles.webMapFallback}>
                      <Text style={styles.webMapText}>
                        Bản đồ hiển thị trên thiết bị di động (Đang có {routeCoordinates.length} điểm đến).
                      </Text>
                    </View>
                  ) : (
                    <MapView ref={mapRef} style={StyleSheet.absoluteFill} initialRegion={initialRegion}>
                      {/* Marker vị trí hiện tại GPS (Mục 2 - Mở rộng 2) */}
                      {userLocation && (
                        <Marker coordinate={userLocation} title="Vị trí của bạn" pinColor="#0284c7">
                          <View style={styles.userLocationDot}>
                            <View style={styles.userLocationInner} />
                          </View>
                        </Marker>
                      )}

                      {/* Marker các điểm đến (đổi xanh lá khi check-in xong) */}
                      {activities.map((act, index) => {
                        const dest = act.destinations;
                        if (!dest || isNaN(Number(dest.latitude)) || isNaN(Number(dest.longitude))) return null;
                        const isDone = !!act.is_completed;

                        return (
                          <Marker
                            key={act.id}
                            coordinate={{
                              latitude: Number(dest.latitude),
                              longitude: Number(dest.longitude),
                            }}
                            title={`${index + 1}. ${dest.name}`}
                            description={isDone ? 'Đã hoàn thành' : `Giờ: ${act.start_time || '--:--'}`}
                          >
                            <View style={[styles.markerBadge, isDone && { backgroundColor: '#10b981' }]}>
                              {isDone ? (
                                <MaterialIcons name="check" size={13} color="#ffffff" />
                              ) : (
                                <Text style={styles.markerBadgeText}>{index + 1}</Text>
                              )}
                            </View>
                            <Callout>
                              <View style={styles.calloutBox}>
                                <Text style={styles.calloutTitle}>{index + 1}. {dest.name}</Text>
                                <Text style={styles.calloutSub}>
                                  {isDone ? 'Đã check-in' : `Giờ: ${act.start_time || 'Chưa định'}`}
                                </Text>
                                {dest.address ? <Text style={styles.calloutAddress}>{dest.address}</Text> : null}
                              </View>
                            </Callout>
                          </Marker>
                        );
                      })}

                      {/* Đường Polyline lộ trình di chuyển */}
                      {routeCoordinates.length > 1 && (
                        <Polyline coordinates={routeCoordinates} strokeColor="#2563eb" strokeWidth={3.5} />
                      )}

                      {/* Đường nối từ GPS đến điểm tiếp theo nếu có định vị */}
                      {userLocation && nextTargetActivity?.destinations && (
                        <Polyline
                          coordinates={[
                            userLocation,
                            {
                              latitude: Number(nextTargetActivity.destinations.latitude),
                              longitude: Number(nextTargetActivity.destinations.longitude),
                            },
                          ]}
                          strokeColor="#f97316"
                          strokeWidth={3}
                          lineDashPattern={[6, 6]}
                        />
                      )}
                    </MapView>
                  )}
                </View>
              )}

              {/* ── TIMELINE DANH SÁCH HOẠT ĐỘNG (KÉO THẢ SẮP XẾP) ── */}
              {viewMode !== 'MAP' && (
                <ScrollView
                  style={styles.timelineScroll}
                  contentContainerStyle={styles.timelineContainer}
                  scrollEnabled={scrollEnabled}
                  refreshControl={
                    <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} colors={['#2563eb']} />
                  }
                >
                  <View style={styles.timelineHeaderRow}>
                    <Text style={styles.timelineSectionTitle}>
                      Lịch trình Ngày {selectedDayNumber} ({orderedActivities.length} hoạt động)
                    </Text>
                    {!isReadOnly && (
                      <TouchableOpacity
                        style={styles.addBtnSmall}
                        onPress={handleOpenAddModal}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.addBtnSmallText}>+ Thêm điểm</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {orderedActivities.length === 0 ? (
                    <View style={styles.emptyDayBox}>
                      <MaterialIcons name="explore" size={42} color="#94a3b8" style={{ marginBottom: 8 }} />
                      <Text style={styles.emptyDayTitle}>Chưa có địa điểm cho ngày này</Text>
                      {!isReadOnly && (
                        <>
                          <Text style={styles.emptyDaySub}>Bấm "+ Thêm điểm" để bắt đầu xếp lịch tham quan.</Text>
                          <TouchableOpacity style={styles.addPrimaryBtn} onPress={handleOpenAddModal}>
                            <Text style={styles.addPrimaryBtnText}>+ Thêm địa điểm ngay</Text>
                          </TouchableOpacity>
                        </>
                      )}
                    </View>
                  ) : (
                    orderedActivities.map((act, index) => {
                      const dest = act.destinations;
                      const isLast = index === orderedActivities.length - 1;
                      const isDone = !isCreateMode && !!act.is_completed;
                      const isNext = !isCreateMode && act.id === nextTargetActivity?.id && !isDone;
                      const startTime = act.start_time?.slice(0, 5) || '--:--';
                      const category = inferCategory(dest?.name, dest?.category);
                      const journalCount = act.journals?.length || 0;
                      const isDragging = draggingId === act.id;
                      const itemPanResponder = getPanResponder(act.id);

                      return (
                        <Animated.View
                          key={act.id}
                          onLayout={(e) => {
                            itemHeights.current[act.id] = e.nativeEvent.layout.height + 12;
                          }}
                          style={[
                            styles.timelineItemRow,
                            isDragging && {
                              zIndex: 999,
                              elevation: 10,
                              transform: [{ translateY: dragY }],
                              opacity: 0.95,
                            },
                          ]}
                        >
                          {/* Trục mốc thời gian */}
                          <View style={styles.timelineAxis}>
                            <Text style={[styles.timelineTimeText, isDone && { color: '#10b981' }]}>
                              {startTime}
                            </Text>
                            <View style={[styles.timelineDot, isDone && { backgroundColor: '#10b981' }]}>
                              {isDone ? (
                                <MaterialIcons name="check" size={12} color="#ffffff" />
                              ) : (
                                <Text style={styles.timelineDotIndex}>{index + 1}</Text>
                              )}
                            </View>
                            {!isLast && <View style={[styles.timelineConnectorLine, isDone && { backgroundColor: '#86efac' }]} />}
                          </View>

                          {/* Card chi tiết hoạt động (Nhấn giữ & kéo trực tiếp card để sắp xếp khi có quyền sửa) */}
                          <View
                            {...(isReadOnly ? {} : itemPanResponder.panHandlers)}
                            onTouchStart={
                              isReadOnly
                                ? undefined
                                : (e) => {
                                    touchStartYRef.current = e.nativeEvent.pageY;
                                    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
                                    longPressTimerRef.current = setTimeout(() => {
                                      draggingIdRef.current = act.id;
                                      setScrollEnabled(false);
                                      setDraggingId(act.id);
                                      dragY.setValue(0);
                                      dragOffsetRef.current = 0;
                                    }, 250);
                                  }
                            }
                            onTouchMove={(e) => {
                              if (!draggingIdRef.current && longPressTimerRef.current) {
                                if (Math.abs(e.nativeEvent.pageY - touchStartYRef.current) > 8) {
                                  clearTimeout(longPressTimerRef.current);
                                  longPressTimerRef.current = null;
                                }
                              }
                            }}
                            onTouchEnd={() => {
                              if (longPressTimerRef.current) {
                                clearTimeout(longPressTimerRef.current);
                                longPressTimerRef.current = null;
                              }
                              if (draggingIdRef.current === act.id) {
                                finishCardDrag();
                              }
                            }}
                            onTouchCancel={() => {
                              if (longPressTimerRef.current) {
                                clearTimeout(longPressTimerRef.current);
                                longPressTimerRef.current = null;
                              }
                              if (draggingIdRef.current === act.id) {
                                finishCardDrag();
                              }
                            }}
                            style={[
                              styles.activityCard,
                              isDone && styles.activityCardDone,
                              isNext && styles.activityCardNext,
                              isDragging && styles.activityCardDragging,
                            ]}
                          >
                            {/* Header Card */}
                            <View style={styles.cardHeaderRow}>
                              <View style={styles.cardTitleBox}>
                                <Text style={styles.cardTitle} numberOfLines={1}>
                                  {dest?.name || 'Điểm dừng chân tự do'}
                                </Text>
                                <View style={styles.cardBadgeRow}>
                                  <View style={styles.categoryBadge}>
                                    <Text style={styles.categoryBadgeText}>{category}</Text>
                                  </View>
                                  {isDone && (
                                    <View style={[styles.categoryBadge, { backgroundColor: '#dcfce7' }]}>
                                      <Text style={[styles.categoryBadgeText, { color: '#15803d' }]}>Đã check-in</Text>
                                    </View>
                                  )}
                                  {isNext && (
                                    <View style={[styles.categoryBadge, { backgroundColor: '#ffedd5', flexDirection: 'row', alignItems: 'center', gap: 2 }]}>
                                      <MaterialIcons name="navigation" size={11} color="#c2410c" />
                                      <Text style={[styles.categoryBadgeText, { color: '#c2410c' }]}>Đang tới</Text>
                                    </View>
                                  )}
                                  {!!act.cost && (
                                    <View style={[styles.categoryBadge, { backgroundColor: '#ecfdf5', flexDirection: 'row', alignItems: 'center', gap: 2 }]}>
                                      <MaterialIcons name="payments" size={11} color="#059669" />
                                      <Text style={[styles.categoryBadgeText, { color: '#059669', fontWeight: 'bold' }]}>
                                        {formatVnd(act.cost)}
                                      </Text>
                                    </View>
                                  )}
                                  {!!act.is_pinned && (
                                    <View style={[styles.categoryBadge, { backgroundColor: '#fef3c7', flexDirection: 'row', alignItems: 'center', gap: 2 }]}>
                                      <MaterialIcons name="push-pin" size={10} color="#d97706" />
                                      <Text style={[styles.categoryBadgeText, { color: '#d97706', fontWeight: 'bold' }]}>
                                        Đã ghim
                                      </Text>
                                    </View>
                                  )}
                                </View>
                              </View>

                              {/* Action buttons: Chỉnh sửa địa điểm & Xóa (Chỉ hiện khi có quyền sửa) */}
                              {!isReadOnly && (
                                <View style={styles.cardActionsRow}>
                                  <TouchableOpacity
                                    style={styles.dragHandleBtn}
                                    onPress={() => handleOpenEditModal(act)}
                                  >
                                    <MaterialIcons name="edit" size={17} color="#2563eb" />
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={styles.deleteBtn}
                                    onPress={() => handleDeleteActivity(act.id, dest?.name || 'Địa điểm')}
                                  >
                                    <MaterialIcons name="close" size={14} color="#ef4444" />
                                  </TouchableOpacity>
                                </View>
                              )}
                            </View>

                            {/* Địa chỉ */}
                            {dest?.address ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                                <MaterialIcons name="place" size={13} color="#64748b" />
                                <Text style={[styles.cardAddress, { marginTop: 0 }]} numberOfLines={1}>{dest.address}</Text>
                              </View>
                            ) : null}

                            {/* Ghi chú */}
                            {act.note ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                                <MaterialIcons name="description" size={13} color="#64748b" />
                                <Text style={[styles.cardNote, { marginTop: 0 }]} numberOfLines={2}>{act.note}</Text>
                              </View>
                            ) : null}

                            {/* Nút Check-in & Nút Nhật ký (Chỉ hiển thị khi không ở chế độ tạo mới và có quyền sửa) */}
                            {!isCreateMode && (
                              <>
                                {!isReadOnly && (
                                  <View style={styles.cardBottomRow}>
                                    <TouchableOpacity
                                      style={[styles.checkInBtn, isDone ? styles.checkInBtnDone : styles.checkInBtnActive]}
                                      onPress={() => handleToggleCheckIn(act)}
                                    >
                                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                                        <MaterialIcons
                                          name={isDone ? 'check-circle' : 'radio-button-unchecked'}
                                          size={14}
                                          color={isDone ? '#15803d' : '#2563eb'}
                                        />
                                        <Text style={[styles.checkInBtnText, isDone && { color: '#15803d' }]}>
                                          {isDone ? 'Đã Check-in' : 'Check-in tại đây'}
                                        </Text>
                                      </View>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                      style={styles.journalBtn}
                                      onPress={() => handleOpenJournalModal(act)}
                                    >
                                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                                        <MaterialIcons name="photo-camera" size={13} color="#475569" />
                                        <Text style={styles.journalBtnText}>
                                          Nhật ký{journalCount > 0 ? ` (${journalCount})` : ''}
                                        </Text>
                                      </View>
                                    </TouchableOpacity>
                                  </View>
                                )}

                                {/* Thư viện ảnh nhật ký thu nhỏ nếu đã có */}
                                {act.journals && act.journals.length > 0 && (
                                  <View style={styles.cardJournalsList}>
                                    {act.journals.map((j) => (
                                      <View key={j.id} style={styles.journalPreviewBox}>
                                        {j.media_urls?.length > 0 && (
                                          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                                            {j.media_urls.map((imgUri, imgIdx) => (
                                              <Image key={imgIdx} source={{ uri: imgUri }} style={styles.journalThumbImg} />
                                            ))}
                                          </ScrollView>
                                        )}
                                        {j.content ? <Text style={styles.journalQuoteText}>"{j.content}"</Text> : null}
                                      </View>
                                    ))}
                                  </View>
                                )}
                              </>
                            )}
                          </View>
                        </Animated.View>
                      );
                    })
                  )}

                  {/* Nút Hoàn tất */}
                  {orderedActivities.length > 0 && (
                    <View style={styles.finishContainer}>
                      <TouchableOpacity style={styles.finishBtn} onPress={handleFinishTrip} activeOpacity={0.88}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                          <MaterialIcons name="check" size={18} color="#ffffff" />
                          <Text style={styles.finishBtnText}>Hoàn tất & Lưu chuyến đi</Text>
                        </View>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* ── KHU VỰC THẢO LUẬN & BÌNH LUẬN PHÂN CẤP (Mục 5.1 & 5.3) ── */}
                  {!isCreateMode && trip.privacy !== 'PRIVATE' && (
                    <View
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: 14,
                        padding: 14,
                        borderWidth: 1,
                        borderColor: '#e2e8f0',
                        marginTop: 12,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                        <MaterialIcons name="forum" size={18} color="#2563eb" />
                        <Text style={{ fontSize: 13, fontWeight: 'bold', color: '#0f172a' }}>
                          Thảo luận & Bình luận ({commentsList.length})
                        </Text>
                      </View>

                      {replyToComment && (
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            backgroundColor: '#eff6ff',
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 6,
                            marginBottom: 8,
                          }}
                        >
                          <Text style={{ fontSize: 11, color: '#2563eb', fontWeight: '600' }}>
                            Đang phản hồi @{replyToComment.user_name}
                          </Text>
                          <TouchableOpacity onPress={() => setReplyToComment(null)}>
                            <MaterialIcons name="close" size={14} color="#2563eb" />
                          </TouchableOpacity>
                        </View>
                      )}

                      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                        <TextInput
                          style={[styles.textInput, { flex: 1 }]}
                          placeholder={
                            replyToComment
                              ? `Viết câu trả lời cho ${replyToComment.user_name}...`
                              : 'Viết bình luận hoặc đặt câu hỏi về lịch trình...'
                          }
                          placeholderTextColor="#94a3b8"
                          value={commentInput}
                          onChangeText={setCommentInput}
                        />
                        <TouchableOpacity
                          style={{
                            backgroundColor: '#2563eb',
                            paddingHorizontal: 14,
                            borderRadius: 8,
                            justifyContent: 'center',
                          }}
                          onPress={handleSendComment}
                        >
                          <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: 'bold' }}>Gửi</Text>
                        </TouchableOpacity>
                      </View>

                      {/* Hiển thị danh sách bình luận gốc và các phản hồi con (Nested Reply) */}
                      {commentsList
                        .filter((c) => !c.parent_comment_id)
                        .map((rootCmt) => {
                          const replies = commentsList.filter(
                            (r) => r.parent_comment_id === rootCmt.id,
                          );
                          return (
                            <View key={rootCmt.id} style={{ marginBottom: 10 }}>
                              <View
                                style={{
                                  backgroundColor: '#f8fafc',
                                  padding: 10,
                                  borderRadius: 10,
                                  borderWidth: 1,
                                  borderColor: '#e2e8f0',
                                }}
                              >
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <Text style={{ fontSize: 12, fontWeight: 'bold', color: '#0f172a' }}>
                                    {rootCmt.user_name}
                                  </Text>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                                    <TouchableOpacity
                                      style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
                                      onPress={() => handleToggleCommentLike(rootCmt.id)}
                                    >
                                      <MaterialIcons
                                        name={rootCmt.is_liked ? 'favorite' : 'favorite-border'}
                                        size={14}
                                        color={rootCmt.is_liked ? '#ef4444' : '#64748b'}
                                      />
                                      <Text style={{ fontSize: 11, color: '#64748b' }}>
                                        {rootCmt.likes_count || 0}
                                      </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity onPress={() => setReplyToComment(rootCmt)}>
                                      <Text style={{ fontSize: 11, fontWeight: 'bold', color: '#2563eb' }}>
                                        Phản hồi
                                      </Text>
                                    </TouchableOpacity>
                                  </View>
                                </View>
                                <Text style={{ fontSize: 12, color: '#334155', marginTop: 4 }}>
                                  {rootCmt.content}
                                </Text>
                              </View>

                              {/* Các phản hồi cấp 2 (Nested Replies) */}
                              {replies.map((rep) => (
                                <View
                                  key={rep.id}
                                  style={{
                                    marginLeft: 22,
                                    marginTop: 6,
                                    backgroundColor: '#f1f5f9',
                                    padding: 8,
                                    borderRadius: 8,
                                    borderLeftWidth: 2.5,
                                    borderLeftColor: '#3b82f6',
                                  }}
                                >
                                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Text style={{ fontSize: 11, fontWeight: 'bold', color: '#1e293b' }}>
                                      ↳ {rep.user_name}
                                    </Text>
                                    <TouchableOpacity
                                      style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
                                      onPress={() => handleToggleCommentLike(rep.id)}
                                    >
                                      <MaterialIcons
                                        name={rep.is_liked ? 'favorite' : 'favorite-border'}
                                        size={13}
                                        color={rep.is_liked ? '#ef4444' : '#64748b'}
                                      />
                                      <Text style={{ fontSize: 10, color: '#64748b' }}>
                                        {rep.likes_count || 0}
                                      </Text>
                                    </TouchableOpacity>
                                  </View>
                                  <Text style={{ fontSize: 11, color: '#334155', marginTop: 2 }}>
                                    {rep.content}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          );
                        })}
                    </View>
                  )}

                  <View style={{ height: 40 }} />
                </ScrollView>
              )}
            </>
          )}
        </View>

        {/* ── 4. MODAL THÊM ĐỊA ĐIỂM (Gợi ý / Tìm kiếm / Tự do) ──────────── */}
        <Modal
          visible={isAddModalVisible}
          animationType="slide"
          transparent
          onRequestClose={() => {
            setIsAddModalVisible(false);
            setEditingActivity(null);
          }}
        >
          <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {editingActivity ? 'Chỉnh sửa địa điểm' : `Thêm địa điểm vào Ngày ${selectedDayNumber}`}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setIsAddModalVisible(false);
                    setEditingActivity(null);
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialIcons name="close" size={20} color="#64748b" />
                </TouchableOpacity>
              </View>

              {!editingActivity && (
                <View style={styles.modalTabRow}>
                  <TouchableOpacity
                    style={[styles.modalTabItem, modalTab === 'quick' && styles.modalTabItemActive]}
                    onPress={() => setModalTab('quick')}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <MaterialIcons name="flash-on" size={14} color={modalTab === 'quick' ? '#2563eb' : '#64748b'} />
                      <Text style={[styles.modalTabText, modalTab === 'quick' && styles.modalTabTextActive]}>Gợi ý nhanh</Text>
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalTabItem, modalTab === 'search' && styles.modalTabItemActive]}
                    onPress={() => setModalTab('search')}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <MaterialIcons name="search" size={14} color={modalTab === 'search' ? '#2563eb' : '#64748b'} />
                      <Text style={[styles.modalTabText, modalTab === 'search' && styles.modalTabTextActive]}>Tìm CSDL</Text>
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalTabItem, modalTab === 'custom' && styles.modalTabItemActive]}
                    onPress={() => setModalTab('custom')}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <MaterialIcons name="edit" size={14} color={modalTab === 'custom' ? '#2563eb' : '#64748b'} />
                      <Text style={[styles.modalTabText, modalTab === 'custom' && styles.modalTabTextActive]}>Nhập tự do</Text>
                    </View>
                  </TouchableOpacity>
                </View>
              )}

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
                {modalTab === 'quick' && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.inputSectionLabel}>Chọn điểm đến phổ biến để thêm nhanh:</Text>
                    {QUICK_DESTINATIONS.map((q, idx) => (
                      <TouchableOpacity key={idx} style={styles.quickCardItem} onPress={() => handleSelectQuickDest(q)}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.quickCardName}>{q.name}</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 }}>
                            <MaterialIcons name="place" size={12} color="#64748b" />
                            <Text style={[styles.quickCardAddress, { marginTop: 0 }]} numberOfLines={1}>{q.address}</Text>
                          </View>
                        </View>
                        <View style={styles.quickCardBadge}>
                          <Text style={styles.quickCardBadgeText}>{q.category}</Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {modalTab === 'search' && (
                  <View style={{ marginTop: 12 }}>
                    <TextInput
                      style={styles.searchInput}
                      placeholder="Nhập tên địa điểm cần tìm..."
                      placeholderTextColor="#9ca3af"
                      value={searchQuery}
                      onChangeText={handleSearchChange}
                      autoFocus
                    />
                    {isSearching ? (
                      <ActivityIndicator size="small" color="#2563eb" style={{ marginTop: 16 }} />
                    ) : searchResults.length > 0 ? (
                      searchResults.map((item) => (
                        <TouchableOpacity key={item.id} style={styles.quickCardItem} onPress={() => handleSelectSearchResult(item)}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.quickCardName}>{item.name}</Text>
                            {item.address ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 }}>
                                <MaterialIcons name="place" size={12} color="#64748b" />
                                <Text style={[styles.quickCardAddress, { marginTop: 0 }]} numberOfLines={1}>{item.address}</Text>
                              </View>
                            ) : null}
                          </View>
                          <MaterialIcons name="arrow-forward" size={18} color="#2563eb" />
                        </TouchableOpacity>
                      ))
                    ) : searchQuery ? (
                      <View style={{ padding: 20, alignItems: 'center' }}>
                        <Text style={{ color: '#6b7280', fontSize: 14 }}>Không tìm thấy trong CSDL.</Text>
                        <TouchableOpacity style={{ marginTop: 8 }} onPress={() => { setDestName(searchQuery); setModalTab('custom'); }}>
                          <Text style={{ color: '#2563eb', fontWeight: 'bold' }}>+ Thêm "{searchQuery}" dưới dạng tự do</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <Text style={{ color: '#9ca3af', textAlign: 'center', marginTop: 20, fontSize: 13 }}>
                        Gõ tên địa điểm vào thanh tìm kiếm...
                      </Text>
                    )}
                  </View>
                )}

                {modalTab === 'custom' && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.inputLabel}>Tên địa điểm <Text style={{ color: '#ef4444' }}>*</Text></Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="VD: Cầu Rồng, Bếp Mẹ Ỉn, Cà phê Trứng..."
                      placeholderTextColor="#9ca3af"
                      value={destName}
                      onChangeText={(text) => {
                        setDestName(text);
                        const autoCat = inferCategory(text);
                        if (autoCat !== 'Tham quan' && (destCategory === 'Tham quan' || !destCategory.trim())) {
                          setDestCategory(autoCat);
                        }
                      }}
                    />

                    <Text style={styles.inputLabel}>Phân loại (tham quan, ẩm thực, mua sắm...)</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="VD: Tham quan, Ẩm thực, Cà phê, Check-in..."
                      placeholderTextColor="#9ca3af"
                      value={destCategory}
                      onChangeText={setDestCategory}
                    />
                    <View style={styles.categoryChipsRow}>
                      {['Tham quan', 'Ẩm thực', 'Mua sắm', 'Cà phê', 'Check-in', 'Lưu trú', 'Giải trí'].map((cat) => {
                        const isSelected = destCategory.trim().toLowerCase() === cat.toLowerCase();
                        return (
                          <TouchableOpacity
                            key={cat}
                            style={[styles.categoryChip, isSelected && styles.categoryChipSelected]}
                            onPress={() => setDestCategory(cat)}
                          >
                            <Text style={[styles.categoryChipText, isSelected && styles.categoryChipTextSelected]}>
                              {cat}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.inputLabel}>Địa chỉ</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="VD: 123 Lê Duẩn, Hải Châu, Đà Nẵng..."
                      placeholderTextColor="#9ca3af"
                      value={destAddress}
                      onChangeText={setDestAddress}
                    />

                    {/* Khu vực Bản đồ chọn vị trí trực quan */}
                    <View style={styles.mapPickerContainer}>
                      <View style={styles.mapPickerHeaderRow}>
                        <Text style={[styles.inputLabel, { marginTop: 0, marginBottom: 0 }]}>Vị trí ghim trên bản đồ</Text>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          <TouchableOpacity
                            style={styles.mapPickerToolBtn}
                            onPress={handleGeocodeCurrentInput}
                            disabled={isGeocodingLoading}
                          >
                            {isGeocodingLoading ? (
                              <ActivityIndicator size="small" color="#2563eb" />
                            ) : (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                                <MaterialIcons name="search" size={13} color="#2563eb" />
                                <Text style={styles.mapPickerToolBtnText}>Tìm vị trí</Text>
                              </View>
                            )}
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.mapPickerToolBtn}
                            onPress={handleUseCurrentLocationForPin}
                            disabled={isGeocodingLoading}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                              <MaterialIcons name="my-location" size={13} color="#0369a1" />
                              <Text style={[styles.mapPickerToolBtnText, { color: '#0369a1' }]}>GPS</Text>
                            </View>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {Platform.OS === 'web' ? (
                        <View style={styles.webMiniMap}>
                          <Text style={{ fontSize: 12, color: '#3730a3' }}>
                            Tọa độ ghim: {customPinCoord?.latitude.toFixed(4) || '16.0612'}, {customPinCoord?.longitude.toFixed(4) || '108.2235'}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.miniMapWrapper}>
                          <MapView
                            ref={miniMapRef}
                            style={styles.miniMap}
                            initialRegion={{
                              latitude: customPinCoord?.latitude || 16.0612,
                              longitude: customPinCoord?.longitude || 108.2235,
                              latitudeDelta: miniMapDelta.latitudeDelta,
                              longitudeDelta: miniMapDelta.longitudeDelta,
                            }}
                            onRegionChangeComplete={(r) => {
                              setMiniMapDelta({
                                latitudeDelta: r.latitudeDelta,
                                longitudeDelta: r.longitudeDelta,
                              });
                            }}
                            onPress={(e) => {
                              const c = e.nativeEvent.coordinate;
                              setCustomPinCoord(c);
                              setDestLat(String(c.latitude));
                              setDestLng(String(c.longitude));
                            }}
                          >
                            {customPinCoord && (
                              <Marker
                                coordinate={customPinCoord}
                                draggable
                                onDragEnd={(e) => {
                                  const c = e.nativeEvent.coordinate;
                                  setCustomPinCoord(c);
                                  setDestLat(String(c.latitude));
                                  setDestLng(String(c.longitude));
                                }}
                                title={destName || 'Vị trí ghim'}
                              />
                            )}
                          </MapView>

                          {/* Nút Zoom +/- nhanh để kiểm tra chi tiết vị trí ghim */}
                          <View style={styles.miniMapZoomControls}>
                            <TouchableOpacity
                              style={styles.miniMapZoomBtn}
                              onPress={() => {
                                const lat = customPinCoord?.latitude || 16.0612;
                                const lng = customPinCoord?.longitude || 108.2235;
                                const nextDelta = Math.max(0.001, miniMapDelta.latitudeDelta * 0.5);
                                setMiniMapDelta({ latitudeDelta: nextDelta, longitudeDelta: nextDelta });
                                miniMapRef.current?.animateToRegion(
                                  { latitude: lat, longitude: lng, latitudeDelta: nextDelta, longitudeDelta: nextDelta },
                                  250,
                                );
                              }}
                            >
                              <MaterialIcons name="add" size={16} color="#1e293b" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.miniMapZoomBtn}
                              onPress={() => {
                                const lat = customPinCoord?.latitude || 16.0612;
                                const lng = customPinCoord?.longitude || 108.2235;
                                const nextDelta = Math.min(0.2, miniMapDelta.latitudeDelta * 2);
                                setMiniMapDelta({ latitudeDelta: nextDelta, longitudeDelta: nextDelta });
                                miniMapRef.current?.animateToRegion(
                                  { latitude: lat, longitude: lng, latitudeDelta: nextDelta, longitudeDelta: nextDelta },
                                  250,
                                );
                              }}
                            >
                              <MaterialIcons name="remove" size={16} color="#1e293b" />
                            </TouchableOpacity>
                          </View>
                        </View>
                      )}

                      <View style={styles.miniMapHintRow}>
                        <MaterialIcons name="touch-app" size={13} color="#2563eb" />
                        <Text style={styles.miniMapHintText}>
                          {customPinCoord
                            ? `Ghim: (${customPinCoord.latitude.toFixed(4)}, ${customPinCoord.longitude.toFixed(4)}) • Chạm bản đồ để đổi vị trí`
                            : 'Chạm vào bản đồ để chọn vị trí chính xác'}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.inputLabel}>Giờ khởi hành (HH:MM)</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="09:00"
                      placeholderTextColor="#9ca3af"
                      value={destStartTime}
                      onChangeText={setDestStartTime}
                    />

                    {/* Mục nhập chi phí (theo yêu cầu) */}
                    <Text style={styles.inputLabel}>Chi phí dự kiến (VND)</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="VD: 150000 (Vé tham quan, ăn uống...)"
                      placeholderTextColor="#9ca3af"
                      keyboardType="numeric"
                      value={destCost}
                      onChangeText={setDestCost}
                    />
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4, marginBottom: 8 }}>
                      {['0', '50000', '100000', '200000', '500000'].map((preset) => {
                        const label = preset === '0' ? 'Miễn phí' : `${Number(preset) / 1000}k`;
                        const isSelected = destCost === preset;
                        return (
                          <TouchableOpacity
                            key={preset}
                            style={[
                              styles.budgetPresetChip,
                              isSelected && styles.budgetPresetChipActive,
                              { paddingVertical: 4, paddingHorizontal: 8 },
                            ]}
                            onPress={() => setDestCost(preset)}
                          >
                            <Text
                              style={[
                                styles.budgetPresetChipText,
                                isSelected && styles.budgetPresetChipTextActive,
                                { fontSize: 11 },
                              ]}
                            >
                              {label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.inputLabel}>Ghi chú thêm</Text>
                    <TextInput
                      style={[styles.textInput, { height: 60 }]}
                      placeholder="Ghi chú tham quan, chụp ảnh, ăn trưa..."
                      placeholderTextColor="#9ca3af"
                      multiline
                      value={destNote}
                      onChangeText={setDestNote}
                    />

                    <TouchableOpacity
                      style={[styles.modalSubmitBtn, isActionLoading && { opacity: 0.7 }]}
                      onPress={handleConfirmAddActivity}
                      disabled={isActionLoading}
                    >
                      {isActionLoading ? (
                        <ActivityIndicator color="#ffffff" size="small" />
                      ) : (
                        <Text style={styles.modalSubmitBtnText}>
                          {editingActivity ? 'Lưu thay đổi' : 'Xác nhận thêm địa điểm'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* ── 5. MODAL VIẾT NHẬT KÝ TRẢI NGHIỆM (Mục 2 - Mở rộng 1) ────────── */}
        <Modal
          visible={isJournalModalVisible}
          animationType="slide"
          transparent
          onRequestClose={() => setIsJournalModalVisible(false)}
        >
          <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                  <MaterialIcons name="photo-camera" size={18} color="#0f172a" />
                  <Text style={styles.modalTitle} numberOfLines={1}>Nhật ký: {targetActivityForJournal?.destinations?.name}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setIsJournalModalVisible(false)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialIcons name="close" size={20} color="#64748b" />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 14 }}>
                <Text style={styles.inputLabel}>Cảm xúc, câu chuyện & lưu ý tại điểm này:</Text>
                <TextInput
                  style={[styles.textInput, { height: 90 }]}
                  placeholder="Hôm nay cảnh rất đẹp, gió mát, mì quảng rất ngon..."
                  placeholderTextColor="#9ca3af"
                  multiline
                  value={journalText}
                  onChangeText={setJournalText}
                />

                <Text style={[styles.inputLabel, { marginTop: 12 }]}>Hình ảnh trải nghiệm đính kèm:</Text>
                <View style={styles.journalImagePickerRow}>
                  <TouchableOpacity style={styles.addPhotoBtn} onPress={handlePickJournalImage}>
                    <MaterialIcons name="add-a-photo" size={24} color="#2563eb" />
                    <Text style={styles.addPhotoBtnText}>+ Thêm ảnh</Text>
                  </TouchableOpacity>

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1, marginLeft: 8 }}>
                    {journalImages.map((uri, idx) => (
                      <View key={idx} style={styles.journalImageWrap}>
                        <Image source={{ uri }} style={styles.journalPreviewImg} />
                        <TouchableOpacity
                          style={styles.removeImgBtn}
                          onPress={() => setJournalImages((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <MaterialIcons name="close" size={12} color="#ffffff" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                </View>

                {/* Mục 2.2: Nút gạt "Đồng thời đăng làm Đánh giá công khai cho địa điểm này" */}
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    backgroundColor: publishAsReview ? '#eff6ff' : '#f8fafc',
                    padding: 10,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: publishAsReview ? '#2563eb' : '#e2e8f0',
                    marginTop: 10,
                  }}
                  onPress={() => setPublishAsReview((prev) => !prev)}
                >
                  <MaterialIcons
                    name={publishAsReview ? 'check-box' : 'check-box-outline-blank'}
                    size={20}
                    color={publishAsReview ? '#2563eb' : '#64748b'}
                  />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#0f172a', flex: 1 }}>
                    Đồng thời đăng làm Đánh giá công khai cho địa điểm này
                  </Text>
                </TouchableOpacity>

                {publishAsReview && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                    <Text style={{ fontSize: 12, color: '#475569', fontWeight: '600' }}>Số sao đánh giá:</Text>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <TouchableOpacity key={s} onPress={() => setJournalRating(s)}>
                        <MaterialIcons
                          name={s <= journalRating ? 'star' : 'star-border'}
                          size={22}
                          color="#f59e0b"
                        />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                <TouchableOpacity style={styles.modalSubmitBtn} onPress={handleSaveJournal}>
                  <Text style={styles.modalSubmitBtnText}>Đăng ký & Đính kèm dòng thời gian</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* ── 6. MODAL CỘNG TÁC NHÓM (Mục 1 - Mở rộng 1: Tạm ẩn) ─────────── */}
        {ENABLE_REALTIME_COLLAB && (
          <Modal
            visible={isCollabModalVisible}
            animationType="slide"
            transparent
            onRequestClose={() => setIsCollabModalVisible(false)}
          >
            <KeyboardAvoidingView
              style={styles.modalOverlay}
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
              <View style={styles.modalSheet}>
                <View style={styles.modalHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <MaterialIcons name="group" size={20} color="#0f172a" />
                    <Text style={styles.modalTitle}>Lập lịch trình nhóm</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setIsCollabModalVisible(false)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <MaterialIcons name="close" size={20} color="#64748b" />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{ paddingVertical: 14 }}
                >
                  {!isReadOnly && (
                    <>
                      <Text style={styles.inputSectionLabel}>Mời bạn bè cùng tham gia chỉnh sửa:</Text>
                      <TextInput
                        style={styles.textInput}
                        placeholder="Nhập email tài khoản bạn bè..."
                        placeholderTextColor="#9ca3af"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        value={inviteEmail}
                        onChangeText={setInviteEmail}
                      />

                      <View style={styles.roleSelectorRow}>
                        <Text style={{ fontSize: 13, color: '#475569', fontWeight: '600' }}>Quyền hạn:</Text>
                        <TouchableOpacity
                          style={[styles.roleChip, inviteRole === 'EDITOR' && styles.roleChipActive]}
                          onPress={() => setInviteRole('EDITOR')}
                        >
                          <Text style={[styles.roleChipText, inviteRole === 'EDITOR' && styles.roleChipTextActive]}>Chỉnh sửa (Editor)</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.roleChip, inviteRole === 'VIEWER' && styles.roleChipActive]}
                          onPress={() => setInviteRole('VIEWER')}
                        >
                          <Text style={[styles.roleChipText, inviteRole === 'VIEWER' && styles.roleChipTextActive]}>Chỉ xem (Viewer)</Text>
                        </TouchableOpacity>
                      </View>

                      <TouchableOpacity style={styles.modalSubmitBtn} onPress={handleInviteMember} disabled={isActionLoading}>
                        <Text style={styles.modalSubmitBtnText}>Gửi lời mời tham gia nhóm</Text>
                      </TouchableOpacity>
                    </>
                  )}

                  <Text style={[styles.inputSectionLabel, { marginTop: isReadOnly ? 0 : 16 }]}>
                    Thành viên trong nhóm ({membersList.length}):
                  </Text>

                  {membersList.length === 0 ? (
                    <Text style={{ color: '#94a3b8', fontStyle: 'italic', marginVertical: 8 }}>
                      Chưa có thành viên nào khác. Hãy mời bạn bè tham gia!
                    </Text>
                  ) : (
                    membersList.map((m) => (
                      <View key={m.id} style={styles.memberItemRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.memberEmail}>{m.email}</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                            <MaterialIcons name={m.role === 'EDITOR' ? 'edit' : 'visibility'} size={12} color="#64748b" />
                            <Text style={[styles.memberRoleText, { marginTop: 0 }]}>
                              {m.role === 'EDITOR' ? 'Quyền chỉnh sửa' : 'Quyền chỉ xem'}
                            </Text>
                          </View>
                        </View>
                        {!isReadOnly && (
                          <TouchableOpacity
                            style={styles.removeMemberBtn}
                            onPress={() => handleRemoveMember(m.id, m.email)}
                          >
                            <Text style={{ color: '#ef4444', fontSize: 12, fontWeight: 'bold' }}>Xóa</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    ))
                  )}
                </ScrollView>
              </View>
            </KeyboardAvoidingView>
          </Modal>
        )}

        {/* ── 7. MODAL THÊM KHOẢN CHI (Mục 2 - Mở rộng 3) ─────────────────── */}
        <Modal
          visible={isExpenseModalVisible}
          animationType="slide"
          transparent
          onRequestClose={() => setIsExpenseModalVisible(false)}
        >
          <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                  <MaterialIcons name="payments" size={20} color="#0f172a" />
                  <Text style={styles.modalTitle}>Thêm khoản chi tiêu thực tế</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setIsExpenseModalVisible(false)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialIcons name="close" size={20} color="#64748b" />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 14 }}>
                <Text style={styles.inputLabel}>Tên khoản chi (*)</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="VD: Mì quảng, Tiền xăng, Vé cáp treo..."
                  placeholderTextColor="#9ca3af"
                  value={expenseTitle}
                  onChangeText={setExpenseTitle}
                />

                <Text style={styles.inputLabel}>Số tiền (VND) (*)</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="VD: 150000"
                  placeholderTextColor="#9ca3af"
                  keyboardType="numeric"
                  value={expenseAmount}
                  onChangeText={setExpenseAmount}
                />

                <Text style={styles.inputLabel}>Danh mục chi tiêu:</Text>
                <View style={styles.expenseCatPickerRow}>
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <TouchableOpacity
                      key={cat.key}
                      style={[styles.expenseCatBtn, expenseCategory === cat.key && styles.expenseCatBtnActive]}
                      onPress={() => setExpenseCategory(cat.key)}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <MaterialIcons
                          name={cat.icon}
                          size={13}
                          color={expenseCategory === cat.key ? '#2563eb' : '#64748b'}
                        />
                        <Text style={[styles.expenseCatText, expenseCategory === cat.key && styles.expenseCatTextActive]}>
                          {cat.label}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Gắn kết với địa điểm tương ứng (Mục 2 - Mở rộng 3: Bước 3) */}
                <Text style={styles.inputLabel}>Gắn kết với địa điểm chuyến đi (tùy chọn):</Text>
                {allTripActivities.length === 0 ? (
                  <Text style={{ fontSize: 11, color: '#94a3b8', marginBottom: 10, fontStyle: 'italic' }}>
                    Chưa có địa điểm nào trong lịch trình
                  </Text>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6, paddingVertical: 4, marginBottom: 12 }}
                  >
                    <TouchableOpacity
                      style={[
                        styles.expenseActivityChip,
                        !selectedExpenseActivityId && styles.expenseActivityChipActive,
                      ]}
                      onPress={() => setSelectedExpenseActivityId(null)}
                    >
                      <Text
                        style={[
                          styles.expenseActivityChipText,
                          !selectedExpenseActivityId && styles.expenseActivityChipTextActive,
                        ]}
                      >
                        Không gắn kết
                      </Text>
                    </TouchableOpacity>
                    {allTripActivities.map((act) => {
                      const isSelected = selectedExpenseActivityId === act.id;
                      return (
                        <TouchableOpacity
                          key={act.id}
                          style={[
                            styles.expenseActivityChip,
                            isSelected && styles.expenseActivityChipActive,
                          ]}
                          onPress={() => setSelectedExpenseActivityId(act.id)}
                        >
                          <MaterialIcons
                            name="place"
                            size={12}
                            color={isSelected ? '#2563eb' : '#64748b'}
                          />
                          <Text
                            style={[
                              styles.expenseActivityChipText,
                              isSelected && styles.expenseActivityChipTextActive,
                            ]}
                            numberOfLines={1}
                          >
                            N{act.dayNumber}: {act.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}

                {/* Mục 2.4: Chọn Người chi trả (paid_by) */}
                <Text style={styles.inputLabel}>Người chi trả:</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                  {['Tôi', ...membersList.map((m) => m.email)].map((payer) => {
                    const isSelected = expensePaidBy === payer;
                    return (
                      <TouchableOpacity
                        key={payer}
                        style={[
                          styles.expenseActivityChip,
                          isSelected && styles.expenseActivityChipActive,
                        ]}
                        onPress={() => setExpensePaidBy(payer)}
                      >
                        <MaterialIcons
                          name="person"
                          size={12}
                          color={isSelected ? '#2563eb' : '#64748b'}
                        />
                        <Text
                          style={[
                            styles.expenseActivityChipText,
                            isSelected && styles.expenseActivityChipTextActive,
                          ]}
                        >
                          {payer}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity style={styles.modalSubmitBtn} onPress={handleSaveExpense} disabled={isActionLoading}>
                  <Text style={styles.modalSubmitBtnText}>Xác nhận lưu khoản chi</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* ── 8. MODAL SỬA NGÂN SÁCH (Mục 2 - Mở rộng 3: Bước 2) ───────────── */}
        <Modal
          visible={isEditBudgetModalVisible}
          animationType="fade"
          transparent
          onRequestClose={() => setIsEditBudgetModalVisible(false)}
        >
          <KeyboardAvoidingView
            style={styles.modalOverlayCenter}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View style={styles.modalCardCenter}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <MaterialIcons name="account-balance-wallet" size={20} color="#2563eb" />
                <Text style={styles.modalTitle}>Thiết lập ngân sách dự kiến ban đầu</Text>
              </View>
              <Text style={{ fontSize: 11, color: '#64748b', marginBottom: 10 }}>
                Ngân sách này được dùng để tính tỷ lệ chi tiêu thực tế, vẽ biểu đồ so sánh và cảnh báo khi chi phí vượt ngưỡng.
              </Text>

              <Text style={styles.inputLabel}>Chọn nhanh mức dự kiến phổ biến:</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {BUDGET_PRESETS.map((presetVal) => (
                  <TouchableOpacity
                    key={presetVal}
                    style={[
                      styles.budgetPresetChip,
                      newBudgetVal === String(presetVal) && styles.budgetPresetChipActive,
                    ]}
                    onPress={() => setNewBudgetVal(String(presetVal))}
                  >
                    <Text
                      style={[
                        styles.budgetPresetChipText,
                        newBudgetVal === String(presetVal) && styles.budgetPresetChipTextActive,
                      ]}
                    >
                      {formatVnd(presetVal)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Hoặc nhập số tiền tùy chọn (VND):</Text>
              <TextInput
                style={[styles.textInput, { marginBottom: 14 }]}
                placeholder="VD: 5000000"
                keyboardType="numeric"
                value={newBudgetVal}
                onChangeText={setNewBudgetVal}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  style={[styles.modalSubmitBtn, { flex: 1, backgroundColor: '#94a3b8' }]}
                  onPress={() => setIsEditBudgetModalVisible(false)}
                >
                  <Text style={styles.modalSubmitBtnText}>Hủy</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalSubmitBtn, { flex: 1 }]}
                  onPress={handleUpdateBudget}
                >
                  <Text style={styles.modalSubmitBtnText}>Lưu thiết lập</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* ── 9. MODAL SAO CHÉP LỊCH TRÌNH KÈM CHỌN NGÀY KHỞI HÀNH MỚI (Mục 1.4) ── */}
        <Modal
          visible={isCloneModalVisible}
          animationType="fade"
          transparent
          onRequestClose={() => setIsCloneModalVisible(false)}
        >
          <KeyboardAvoidingView
            style={styles.modalOverlayCenter}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View style={styles.modalCardCenter}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <MaterialIcons name="content-copy" size={20} color="#2563eb" />
                <Text style={styles.modalTitle}>Sao chép lịch trình</Text>
              </View>
              <Text style={{ fontSize: 11, color: '#64748b', marginBottom: 10 }}>
                Hệ thống sẽ sao chép khung lịch trình ({days.length} ngày) và tự động tịnh tiến theo ngày khởi hành mới của bạn (không sao chép nhật ký hay chi phí cá nhân của bản gốc).
              </Text>

              <Text style={styles.inputLabel}>Ngày khởi hành dự kiến mới (YYYY-MM-DD):</Text>
              <TextInput
                style={[styles.textInput, { marginBottom: 14 }]}
                placeholder="VD: 2026-12-01"
                value={cloneStartDateStr}
                onChangeText={setCloneStartDateStr}
              />

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  style={[styles.modalSubmitBtn, { flex: 1, backgroundColor: '#94a3b8' }]}
                  onPress={() => setIsCloneModalVisible(false)}
                >
                  <Text style={styles.modalSubmitBtnText}>Hủy</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalSubmitBtn, { flex: 1 }]}
                  onPress={handleConfirmCloneTrip}
                >
                  <Text style={styles.modalSubmitBtnText}>Sao chép ngay</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

// ─── STYLESHEET ─────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#ffffff' },
  container: { flex: 1, backgroundColor: '#f8fafc' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#f8fafc' },
  loadingText: { marginTop: 12, fontSize: 14, color: '#64748b' },
  errorText: { fontSize: 16, color: '#ef4444', textAlign: 'center', marginBottom: 16 },
  backBtnPrimary: { backgroundColor: '#2563eb', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  backBtnPrimaryText: { color: '#ffffff', fontSize: 15, fontWeight: 'bold' },

  // Header
  header: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 12 : 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  headerBackBtn: { paddingRight: 10, paddingVertical: 4 },
  backIcon: { fontSize: 24, color: '#1e293b', fontWeight: 'bold' },
  headerTitleBox: { flex: 1 },
  headerTitle: { fontSize: 17, fontWeight: 'bold', color: '#0f172a', letterSpacing: -0.3 },
  headerSubtitle: { fontSize: 11, color: '#64748b', marginTop: 2 },
  headerRightActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerIconBtn: {
    backgroundColor: '#f1f5f9',
    width: 34,
    height: 34,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerIconText: { fontSize: 16 },
  headerCollabBtn: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
  },
  viewerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 8,
  },
  viewerBannerText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: '#92400e',
  },
  viewerCloneChip: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  viewerCloneChipText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  headerCollabText: { fontSize: 11, color: '#2563eb', fontWeight: 'bold' },

  // Action toolbar
  actionToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  viewModeToggle: { flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 8, padding: 2, flex: 1 },
  viewModeBtn: { flex: 1, paddingVertical: 6, alignItems: 'center', borderRadius: 6 },
  viewModeActive: { backgroundColor: '#2563eb' },
  viewModeText: { fontSize: 11, fontWeight: '600', color: '#64748b' },
  viewModeTextActive: { color: '#ffffff' },
  optimizeBtn: { backgroundColor: '#1e40af', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  optimizeBtnText: { color: '#ffffff', fontSize: 11, fontWeight: 'bold' },

  // Day selector & stats
  daySelectorContainer: { backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', paddingTop: 8, paddingBottom: 6 },
  dayScroll: { paddingHorizontal: 16, gap: 8 },
  dayTab: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', alignItems: 'center' },
  dayTabActive: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  dayTabNum: { fontSize: 12, fontWeight: 'bold', color: '#475569' },
  dayTabDate: { fontSize: 10, color: '#94a3b8', marginTop: 2 },
  dayTabTextActive: { color: '#2563eb' },
  dayStatsBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  statsBadgeRow: { flexDirection: 'row', gap: 6 },
  statBadge: { backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statBadgeText: { fontSize: 11, color: '#475569', fontWeight: '600' },
  gpsActionsRow: { flexDirection: 'row', gap: 6 },
  gpsBtn: { backgroundColor: '#e0f2fe', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  gpsBtnText: { fontSize: 11, color: '#0369a1', fontWeight: 'bold' },
  navNextBtn: { backgroundColor: '#ffedd5', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  navNextBtnText: { fontSize: 11, color: '#c2410c', fontWeight: 'bold' },

  // Content body
  contentBody: { flex: 1 },
  mapContainer: { width: '100%', backgroundColor: '#e2e8f0' },
  mapSplit: { height: 230 },
  mapFull: { flex: 1 },
  webMapFallback: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16, backgroundColor: '#e0e7ff' },
  webMapText: { fontSize: 13, color: '#3730a3', textAlign: 'center' },

  // Markers
  markerBadge: {
    backgroundColor: '#2563eb',
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
    elevation: 4,
  },
  markerBadgeText: { color: '#ffffff', fontSize: 11, fontWeight: 'bold' },
  userLocationDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(2, 132, 199, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  userLocationInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#0284c7',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  calloutBox: { padding: 4, minWidth: 140 },
  calloutTitle: { fontSize: 12, fontWeight: 'bold', color: '#0f172a' },
  calloutSub: { fontSize: 10, color: '#2563eb', marginTop: 2 },
  calloutAddress: { fontSize: 9, color: '#64748b', marginTop: 2 },

  // Timeline
  timelineScroll: { flex: 1 },
  timelineContainer: { paddingHorizontal: 16, paddingTop: 12 },
  timelineHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  timelineSectionTitle: { fontSize: 14, fontWeight: 'bold', color: '#0f172a' },
  addBtnSmall: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  addBtnSmallText: { color: '#2563eb', fontSize: 11, fontWeight: 'bold' },

  emptyDayBox: { padding: 26, alignItems: 'center', backgroundColor: '#ffffff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', marginTop: 10 },
  emptyDayEmoji: { fontSize: 36, marginBottom: 8 },
  emptyDayTitle: { fontSize: 14, fontWeight: 'bold', color: '#1e293b', marginBottom: 4 },
  emptyDaySub: { fontSize: 12, color: '#64748b', textAlign: 'center', marginBottom: 14 },
  addPrimaryBtn: { backgroundColor: '#2563eb', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 8 },
  addPrimaryBtnText: { color: '#ffffff', fontSize: 12, fontWeight: 'bold' },

  timelineItemRow: { flexDirection: 'row', marginBottom: 12 },
  timelineAxis: { width: 48, alignItems: 'center', paddingTop: 2 },
  timelineTimeText: { fontSize: 10, fontWeight: 'bold', color: '#2563eb', marginBottom: 4 },
  timelineDot: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#2563eb', justifyContent: 'center', alignItems: 'center', zIndex: 2 },
  timelineDotIndex: { color: '#ffffff', fontSize: 10, fontWeight: 'bold' },
  timelineConnectorLine: { position: 'absolute', top: 38, bottom: -16, width: 2, backgroundColor: '#cbd5e1', zIndex: 1 },

  activityCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    elevation: 1,
  },
  activityCardDone: { borderColor: '#86efac', backgroundColor: '#f0fdf4' },
  activityCardNext: { borderColor: '#fdba74', borderWidth: 1.5 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 },
  cardTitleBox: { flex: 1, marginRight: 6 },
  cardTitle: { fontSize: 14, fontWeight: 'bold', color: '#0f172a' },
  cardBadgeRow: { flexDirection: 'row', gap: 4, marginTop: 4 },
  categoryBadge: { alignSelf: 'flex-start', backgroundColor: '#f1f5f9', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  categoryBadgeText: { fontSize: 10, fontWeight: '600', color: '#64748b' },
  cardActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dragHandleBtn: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dragHandleBtnActive: {
    backgroundColor: '#dbeafe',
  },
  activityCardDragging: {
    borderColor: '#2563eb',
    borderWidth: 1.5,
    backgroundColor: '#f8fafc',
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  dragHintText: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  moveBtn: { width: 22, height: 22, borderRadius: 4, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center' },
  moveBtnDisabled: { opacity: 0.3 },
  moveBtnText: { fontSize: 10, color: '#475569', fontWeight: 'bold' },
  deleteBtn: { width: 26, height: 26, borderRadius: 6, backgroundColor: '#fee2e2', justifyContent: 'center', alignItems: 'center' },
  deleteBtnText: { fontSize: 11, color: '#ef4444', fontWeight: 'bold' },
  cardAddress: { fontSize: 11, color: '#64748b', marginTop: 4 },
  cardNote: { fontSize: 11, color: '#475569', fontStyle: 'italic', marginTop: 4 },

  cardBottomRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  checkInBtn: { flex: 1, paddingVertical: 6, borderRadius: 6, alignItems: 'center' },
  checkInBtnActive: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe' },
  checkInBtnDone: { backgroundColor: '#dcfce7', borderWidth: 1, borderColor: '#86efac' },
  checkInBtnText: { fontSize: 11, fontWeight: 'bold', color: '#2563eb' },
  journalBtn: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, alignItems: 'center' },
  journalBtnText: { fontSize: 11, fontWeight: 'bold', color: '#475569' },

  cardJournalsList: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  journalPreviewBox: { marginBottom: 6 },
  journalThumbImg: { width: 50, height: 50, borderRadius: 6, marginRight: 6 },
  journalQuoteText: { fontSize: 11, color: '#334155', fontStyle: 'italic' },

  finishContainer: { marginTop: 14, marginBottom: 10 },
  finishBtn: { backgroundColor: '#10b981', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  finishBtnText: { color: '#ffffff', fontSize: 14, fontWeight: 'bold' },

  // ── View Budget Styles ──
  budgetScroll: { flex: 1 },

  // Alerts
  alertBannerDanger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fef2f2',
    borderWidth: 1.5,
    borderColor: '#fca5a5',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  alertBannerDangerTitle: { fontSize: 13, fontWeight: 'bold', color: '#b91c1c', marginBottom: 2 },
  alertBannerDangerDesc: { fontSize: 11, color: '#7f1d1d', lineHeight: 16 },

  alertBannerWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#fcd34d',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  alertBannerWarningTitle: { fontSize: 13, fontWeight: 'bold', color: '#b45309', marginBottom: 2 },
  alertBannerWarningDesc: { fontSize: 11, color: '#78350f', lineHeight: 16 },

  alertBannerGood: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  alertBannerGoodDesc: { fontSize: 11, color: '#166534', flex: 1, fontWeight: '500' },

  // Overview Card
  budgetCard: { backgroundColor: '#ffffff', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 14 },
  budgetCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  budgetCardTitle: { fontSize: 14, fontWeight: 'bold', color: '#0f172a' },
  budgetEditLink: { fontSize: 12, color: '#2563eb', fontWeight: '600' },
  budgetFiguresRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  budgetFig: { alignItems: 'center' },
  budgetFigLabel: { fontSize: 10, color: '#64748b', marginBottom: 2 },
  budgetFigVal: { fontSize: 14, fontWeight: 'bold', color: '#0f172a' },
  progressTrack: { height: 8, backgroundColor: '#f1f5f9', borderRadius: 4, overflow: 'hidden', marginBottom: 6 },
  progressBar: { height: 8, borderRadius: 4 },
  progressPercentText: { fontSize: 11, color: '#64748b', fontWeight: '600', textAlign: 'center' },

  // Visual Comparison Chart (Bước 4)
  chartCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  chartHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  chartTitle: { fontSize: 13, fontWeight: 'bold', color: '#0f172a' },
  chartBody: { alignItems: 'center' },
  chartBarsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    height: 130,
    width: '100%',
    paddingHorizontal: 20,
    paddingBottom: 4,
  },
  chartBarCol: { alignItems: 'center', width: 95 },
  chartBarValText: { fontSize: 10, fontWeight: 'bold', color: '#1e293b', marginBottom: 6, textAlign: 'center' },
  barTrack: {
    width: 44,
    height: 90,
    backgroundColor: '#f1f5f9',
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFillEstimated: { width: '100%', backgroundColor: '#3b82f6', borderRadius: 6 },
  barFillSpent: { width: '100%', backgroundColor: '#10b981', borderRadius: 6 },
  chartBarLabel: { fontSize: 11, color: '#475569', marginTop: 8, fontWeight: '600', textAlign: 'center' },
  chartBaseline: { width: '100%', height: 2, backgroundColor: '#cbd5e1' },
  chartLegendRow: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 12 },
  chartLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chartLegendDot: { width: 10, height: 10, borderRadius: 3 },
  chartLegendText: { fontSize: 11, color: '#64748b' },

  // Category breakdown card
  categoryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  categoryPillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  categoryPillItem: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, minWidth: '47%', flex: 1 },
  categoryPillLabel: { fontSize: 11, color: '#64748b' },
  categoryPillPct: { fontSize: 11, color: '#64748b', fontWeight: 'bold' },
  categoryPillAmount: { fontSize: 12, fontWeight: 'bold', color: '#0f172a', marginTop: 2 },
  catMiniProgressTrack: { height: 4, backgroundColor: '#e2e8f0', borderRadius: 2, marginTop: 6, overflow: 'hidden' },
  catMiniProgressBar: { height: 4, backgroundColor: '#3b82f6', borderRadius: 2 },

  // Expense list
  expenseSectionHeader: { fontSize: 13, fontWeight: 'bold', color: '#334155', marginBottom: 8 },
  expenseListHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  addExpenseBtn: { backgroundColor: '#2563eb', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
  addExpenseBtnText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },
  emptyExpenseBox: { backgroundColor: '#fff', padding: 24, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0' },
  emptyExpenseTitle: { fontSize: 13, fontWeight: 'bold', color: '#1e293b', marginTop: 6 },
  emptyExpenseSub: { fontSize: 11, color: '#64748b', textAlign: 'center', marginTop: 2 },
  expenseItemRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 8 },
  expenseItemTitle: { fontSize: 13, fontWeight: 'bold', color: '#0f172a' },
  expenseItemSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  expenseItemAmount: { fontSize: 13, fontWeight: 'bold', color: '#ef4444', marginRight: 8 },
  deleteExpenseBtn: { padding: 4 },
  deleteExpenseBtnText: { fontSize: 13, color: '#94a3b8', fontWeight: 'bold' },

  // Expense linked badge (Bước 3)
  expenseLinkedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#eff6ff',
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 4,
  },
  expenseLinkedText: { fontSize: 10, color: '#2563eb', fontWeight: '600' },

  // Activity chips in modal (Bước 3)
  expenseActivityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  expenseActivityChipActive: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  expenseActivityChipText: { fontSize: 11, color: '#64748b' },
  expenseActivityChipTextActive: { color: '#2563eb', fontWeight: 'bold' },

  // Budget preset chips (Bước 2)
  budgetPresetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  budgetPresetChipActive: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  budgetPresetChipText: { fontSize: 11, color: '#475569', fontWeight: '600' },
  budgetPresetChipTextActive: { color: '#2563eb', fontWeight: 'bold' },

  // ── Modals General ──
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.45)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: '#ffffff', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 16, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  modalTitle: { fontSize: 15, fontWeight: 'bold', color: '#0f172a', flex: 1, marginRight: 8 },
  modalCloseText: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  modalSubmitBtn: { backgroundColor: '#2563eb', borderRadius: 8, paddingVertical: 11, alignItems: 'center', marginTop: 14, marginBottom: 8 },
  modalSubmitBtnText: { color: '#ffffff', fontSize: 13, fontWeight: 'bold' },

  // Add Dest tabs
  modalTabRow: { flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 8, padding: 3, marginTop: 10, marginBottom: 6 },
  modalTabItem: { flex: 1, paddingVertical: 7, alignItems: 'center', borderRadius: 6 },
  modalTabItemActive: { backgroundColor: '#ffffff', elevation: 1 },
  modalTabText: { fontSize: 11, color: '#64748b', fontWeight: '600' },
  modalTabTextActive: { color: '#2563eb', fontWeight: 'bold' },
  inputSectionLabel: { fontSize: 12, fontWeight: '600', color: '#475569', marginBottom: 6 },
  inputLabel: { fontSize: 12, fontWeight: '600', color: '#334155', marginTop: 8, marginBottom: 4 },
  textInput: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, color: '#0f172a' },
  categoryChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6, marginBottom: 2 },
  categoryChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' },
  categoryChipSelected: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  categoryChipText: { fontSize: 11, color: '#64748b', fontWeight: '500' },
  categoryChipTextSelected: { color: '#2563eb', fontWeight: 'bold' },
  inputRow: { flexDirection: 'row' },
  quickCardItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 8, padding: 8, marginBottom: 6 },
  quickCardName: { fontSize: 12, fontWeight: 'bold', color: '#0f172a' },
  quickCardAddress: { fontSize: 10, color: '#64748b', marginTop: 2 },
  quickCardBadge: { backgroundColor: '#eff6ff', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  quickCardBadgeText: { fontSize: 9, color: '#2563eb', fontWeight: '600' },
  searchInput: { backgroundColor: '#f1f5f9', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, color: '#0f172a', borderWidth: 1, borderColor: '#cbd5e1' },

  // Journal Image Picker
  journalImagePickerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 6 },
  addPhotoBtn: { width: 70, height: 70, borderRadius: 8, borderWidth: 1.5, borderColor: '#2563eb', borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center', backgroundColor: '#eff6ff' },
  addPhotoBtnText: { fontSize: 10, color: '#2563eb', fontWeight: 'bold', marginTop: 2 },
  journalImageWrap: { position: 'relative', marginRight: 8 },
  journalPreviewImg: { width: 70, height: 70, borderRadius: 8 },
  removeImgBtn: { position: 'absolute', top: -5, right: -5, width: 18, height: 18, borderRadius: 9, backgroundColor: '#ef4444', justifyContent: 'center', alignItems: 'center' },

  // Collab
  roleSelectorRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  roleChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' },
  roleChipActive: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  roleChipText: { fontSize: 11, color: '#64748b' },
  roleChipTextActive: { color: '#2563eb', fontWeight: 'bold' },
  memberItemRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 6 },
  memberEmail: { fontSize: 12, fontWeight: 'bold', color: '#0f172a' },
  memberRoleText: { fontSize: 10, color: '#64748b', marginTop: 2 },
  removeMemberBtn: { padding: 4 },

  // Expense Modal Category
  expenseCatPickerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 },
  expenseCatBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' },
  expenseCatBtnActive: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  expenseCatText: { fontSize: 11, color: '#64748b' },
  expenseCatTextActive: { color: '#2563eb', fontWeight: 'bold' },

  // Center Modal
  modalOverlayCenter: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.45)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCardCenter: { width: '100%', maxWidth: 340, backgroundColor: '#fff', borderRadius: 16, padding: 20 },

  // Map Picker
  mapPickerContainer: { marginTop: 10, marginBottom: 8 },
  mapPickerHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  mapPickerToolBtn: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  mapPickerToolBtnText: { color: '#2563eb', fontSize: 11, fontWeight: 'bold' },
  miniMapWrapper: { position: 'relative', height: 170, borderRadius: 10, overflow: 'hidden', borderWidth: 1.5, borderColor: '#bfdbfe' },
  miniMap: { width: '100%', height: '100%' },
  miniMapZoomControls: { position: 'absolute', right: 8, bottom: 8, gap: 6 },
  miniMapZoomBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
  },
  webMiniMap: { height: 50, backgroundColor: '#eff6ff', borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  miniMapHintRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  miniMapHintText: { fontSize: 11, color: '#64748b', fontStyle: 'italic' },
});
