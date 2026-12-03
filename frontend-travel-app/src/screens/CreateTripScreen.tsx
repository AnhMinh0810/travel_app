import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MainStackParamList } from '../navigation/AppNavigator';
import { tripsApi } from '../services/trips.api';

type Props = NativeStackScreenProps<MainStackParamList, 'CreateTrip'>;

export default function CreateTripScreen({ navigation }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState<Date>(new Date());
  const [endDate, setEndDate] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2); // Mặc định chuyến đi 3 ngày 2 đêm
    return d;
  });

  // Chỉ cho phép hiển thị 1 lịch tại 1 thời điểm ('start' | 'end' | null)
  const [activeDatePicker, setActiveDatePicker] = useState<'start' | 'end' | null>(null);
  const [estimatedBudget, setEstimatedBudget] = useState<string>('5000000');
  const [travelStyle, setTravelStyle] = useState<string>('Nghỉ dưỡng');
  const [privacy, setPrivacy] = useState<'PUBLIC' | 'FRIENDS' | 'PRIVATE'>('PUBLIC');
  const [isLoading, setIsLoading] = useState(false);

  // Format Date -> YYYY-MM-DD
  const formatDateForApi = (date: Date): string => {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  // Format Date hiển thị -> DD/MM/YYYY
  const formatDateDisplay = (date: Date): string => {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = date.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  // Tính số ngày dự kiến
  const calculateTotalDays = (): number => {
    const msPerDay = 1000 * 60 * 60 * 24;
    const s = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const e = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    return Math.max(1, Math.round((e.getTime() - s.getTime()) / msPerDay) + 1);
  };

  const onStartDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setActiveDatePicker(null);
    }
    if (event.type === 'set' && selectedDate) {
      setStartDate(selectedDate);
      // Nếu ngày kết thúc nhỏ hơn ngày bắt đầu thì tự điều chỉnh ngày kết thúc
      if (selectedDate > endDate) {
        setEndDate(selectedDate);
      }
    } else if (event.type === 'dismissed') {
      setActiveDatePicker(null);
    }
  };

  const onEndDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setActiveDatePicker(null);
    }
    if (event.type === 'set' && selectedDate) {
      if (selectedDate < startDate) {
        Alert.alert('Ngày không hợp lệ', 'Ngày kết thúc phải diễn ra cùng hoặc sau ngày bắt đầu.');
        return;
      }
      setEndDate(selectedDate);
    } else if (event.type === 'dismissed') {
      setActiveDatePicker(null);
    }
  };

  const handleCreateTrip = async () => {
    if (!title.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập Tên chuyến đi (ví dụ: Khám phá Đà Lạt 3N2Đ).');
      return;
    }

    if (endDate < startDate) {
      Alert.alert('Lỗi thời gian', 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.');
      return;
    }

    try {
      setIsLoading(true);
      const parsedBudget = parseFloat(estimatedBudget.replace(/[^0-9]/g, ''));
      const newTrip = await tripsApi.createTrip({
        title: title.trim(),
        description: description.trim() || undefined,
        start_date: formatDateForApi(startDate),
        end_date: formatDateForApi(endDate),
        estimated_budget: !isNaN(parsedBudget) && parsedBudget > 0 ? parsedBudget : 5000000,
        travel_style: travelStyle,
        privacy,
      });

      // Điều hướng ngay sang màn hình TripDetailScreen và truyền tripId (chế độ tạo/lập kế hoạch)
      navigation.replace('TripDetail', { tripId: newTrip.id, mode: 'create' });
    } catch (error: any) {
      const errorMsg =
        error.response?.data?.message ||
        error.message ||
        'Không thể tạo chuyến đi. Vui lòng kiểm tra kết nối mạng và thử lại.';
      Alert.alert('Tạo lịch trình thất bại', Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const totalDays = calculateTotalDays();

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* ── Header ── */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialIcons name="arrow-back" size={22} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Tạo chuyến đi mới</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {/* Banner tiến trình bước 1, 2, 3 */}
        <View style={styles.stepBanner}>
          <View style={styles.stepBadge}>
            <Text style={styles.stepBadgeText}>Bước 1 / 3</Text>
          </View>
          <Text style={styles.stepTitle}>Thiết lập thông tin cơ bản</Text>
          <Text style={styles.stepSubtitle}>
            Hệ thống sẽ tự động phân chia lịch trình thành {totalDays} ngày dựa trên thời gian bạn chọn.
          </Text>
        </View>

        {/* ── Form nhập liệu ── */}
        <View style={styles.formCard}>
          {/* Tên chuyến đi */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Tên chuyến đi <Text style={styles.required}>*</Text></Text>
            <TextInput
              style={styles.input}
              placeholder="VD: Khám phá Đà Lạt 3N2Đ, Du hí Phú Quốc..."
              placeholderTextColor="#94a3b8"
              value={title}
              onChangeText={setTitle}
              maxLength={100}
            />
          </View>

          {/* Mô tả ngắn */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Mô tả ngắn</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Ghi chú mục đích, phong cách chuyến đi, bạn đồng hành..."
              placeholderTextColor="#94a3b8"
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              maxLength={300}
            />
          </View>

          {/* ── Chọn ngày bắt đầu & kết thúc ── */}
          <View style={styles.dateSection}>
            <Text style={styles.label}>Khoảng thời gian <Text style={styles.required}>*</Text></Text>

            <View style={styles.dateRow}>
              {/* Ngày bắt đầu */}
              <TouchableOpacity
                style={[
                  styles.datePickerBtn,
                  activeDatePicker === 'start' && styles.datePickerBtnActive,
                ]}
                onPress={() => setActiveDatePicker((prev) => (prev === 'start' ? null : 'start'))}
                activeOpacity={0.7}
              >
                <Text style={[
                  styles.datePickerLabel,
                  activeDatePicker === 'start' && styles.datePickerLabelActive,
                ]}>Ngày bắt đầu</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                  <MaterialIcons name="event" size={14} color="#2563eb" style={{ marginRight: 4 }} />
                  <Text style={styles.datePickerValue}>{formatDateDisplay(startDate)}</Text>
                </View>
              </TouchableOpacity>

              <MaterialIcons name="arrow-forward" size={18} color="#94a3b8" />

              {/* Ngày kết thúc */}
              <TouchableOpacity
                style={[
                  styles.datePickerBtn,
                  activeDatePicker === 'end' && styles.datePickerBtnActive,
                ]}
                onPress={() => setActiveDatePicker((prev) => (prev === 'end' ? null : 'end'))}
                activeOpacity={0.7}
              >
                <Text style={[
                  styles.datePickerLabel,
                  activeDatePicker === 'end' && styles.datePickerLabelActive,
                ]}>Ngày kết thúc</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                  <MaterialIcons name="event" size={14} color="#2563eb" style={{ marginRight: 4 }} />
                  <Text style={styles.datePickerValue}>{formatDateDisplay(endDate)}</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* DateTimePicker Modals - Đảm bảo chỉ 1 lịch duy nhất hiển thị */}
            {activeDatePicker === 'start' && (
              <View style={styles.inlinePickerContainer}>
                <View style={styles.pickerHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <MaterialIcons name="date-range" size={16} color="#2563eb" style={{ marginRight: 6 }} />
                    <Text style={styles.pickerTitle}>Chọn ngày bắt đầu</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.pickerCloseBtn}
                    onPress={() => setActiveDatePicker(null)}
                  >
                    <Text style={styles.pickerCloseBtnText}>Đóng</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.pickerWrapper}>
                  <DateTimePicker
                    value={startDate}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'inline' : 'default'}
                    minimumDate={new Date()}
                    onChange={onStartDateChange}
                  />
                </View>
              </View>
            )}

            {activeDatePicker === 'end' && (
              <View style={styles.inlinePickerContainer}>
                <View style={styles.pickerHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <MaterialIcons name="date-range" size={16} color="#2563eb" style={{ marginRight: 6 }} />
                    <Text style={styles.pickerTitle}>Chọn ngày kết thúc</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.pickerCloseBtn}
                    onPress={() => setActiveDatePicker(null)}
                  >
                    <Text style={styles.pickerCloseBtnText}>Đóng</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.pickerWrapper}>
                  <DateTimePicker
                    value={endDate}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'inline' : 'default'}
                    minimumDate={startDate}
                    onChange={onEndDateChange}
                  />
                </View>
              </View>
            )}

            {/* Thẻ tóm tắt số ngày tự động sinh */}
            <View style={styles.durationCard}>
              <View style={styles.durationIconBox}>
                <MaterialIcons name="schedule" size={20} color="#2563eb" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.durationTitle}>Thời lượng dự kiến: {totalDays} Ngày</Text>
                <Text style={styles.durationSubtitle}>
                  Tự động khởi tạo tab từ Ngày 1 ({formatDateDisplay(startDate)}) đến Ngày {totalDays} ({formatDateDisplay(endDate)})
                </Text>
              </View>
            </View>
          </View>

          {/* ── Ngân sách dự kiến ban đầu (Mục 1.1) ── */}
          <View style={[styles.inputGroup, { marginTop: 14 }]}>
            <Text style={styles.label}>Ngân sách dự kiến ban đầu (VND)</Text>
            <TextInput
              style={styles.input}
              placeholder="VD: 5000000"
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              value={estimatedBudget}
              onChangeText={setEstimatedBudget}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {[
                { label: '2 Triệu', val: '2000000' },
                { label: '5 Triệu', val: '5000000' },
                { label: '10 Triệu', val: '10000000' },
                { label: '15 Triệu', val: '15000000' },
              ].map((b) => {
                const isSelected = estimatedBudget === b.val;
                return (
                  <TouchableOpacity
                    key={b.val}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: isSelected ? '#2563eb' : '#e2e8f0',
                      backgroundColor: isSelected ? '#eff6ff' : '#f8fafc',
                    }}
                    onPress={() => setEstimatedBudget(b.val)}
                  >
                    <Text style={{ fontSize: 12, fontWeight: isSelected ? '700' : '500', color: isSelected ? '#2563eb' : '#475569' }}>
                      {b.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* ── Phong cách chuyến đi (Mục 1.1 & 4.2) ── */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Phong cách chuyến đi</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[
                { label: 'Nghỉ dưỡng', icon: 'beach-access' as const },
                { label: 'Phượt', icon: 'two-wheeler' as const },
                { label: 'Ẩm thực', icon: 'restaurant' as const },
                { label: 'Gia đình', icon: 'family-restroom' as const },
                { label: 'Cặp đôi', icon: 'favorite' as const },
                { label: 'Nhóm bạn', icon: 'groups' as const },
              ].map((st) => {
                const isSelected = travelStyle === st.label;
                return (
                  <TouchableOpacity
                    key={st.label}
                    style={{
                      width: '31.3%',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      paddingHorizontal: 6,
                      paddingVertical: 9,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: isSelected ? '#2563eb' : '#e2e8f0',
                      backgroundColor: isSelected ? '#eff6ff' : '#f8fafc',
                    }}
                    onPress={() => setTravelStyle(st.label)}
                  >
                    <MaterialIcons name={st.icon} size={14} color={isSelected ? '#2563eb' : '#64748b'} />
                    <Text
                      style={{ fontSize: 11, fontWeight: isSelected ? '700' : '500', color: isSelected ? '#2563eb' : '#475569' }}
                      numberOfLines={1}
                    >
                      {st.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* ── Quyền riêng tư lịch trình (Mục 5.1) ── */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Quyền riêng tư hiển thị</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[
                { key: 'PUBLIC' as const, label: 'Công khai', icon: 'public' as const },
                { key: 'FRIENDS' as const, label: 'Bạn bè', icon: 'group' as const },
                { key: 'PRIVATE' as const, label: 'Chỉ mình tôi', icon: 'lock' as const },
              ].map((pv) => {
                const isSelected = privacy === pv.key;
                return (
                  <TouchableOpacity
                    key={pv.key}
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      paddingVertical: 8,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: isSelected ? '#2563eb' : '#e2e8f0',
                      backgroundColor: isSelected ? '#eff6ff' : '#f8fafc',
                    }}
                    onPress={() => setPrivacy(pv.key)}
                  >
                    <MaterialIcons name={pv.icon} size={14} color={isSelected ? '#2563eb' : '#64748b'} />
                    <Text style={{ fontSize: 11, fontWeight: isSelected ? '700' : '500', color: isSelected ? '#2563eb' : '#475569' }}>
                      {pv.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        {/* ── Nút Tiếp tục / Tạo lịch trình ── */}
        <TouchableOpacity
          style={[styles.submitBtn, isLoading && styles.submitBtnDisabled]}
          onPress={handleCreateTrip}
          disabled={isLoading}
          activeOpacity={0.8}
        >
          {isLoading ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={styles.submitBtnText}>Tiếp tục / Tạo lịch trình</Text>
              <MaterialIcons name="arrow-forward" size={18} color="#ffffff" style={{ marginLeft: 6 }} />
            </View>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 54 : 16,
    paddingHorizontal: 16,
    paddingBottom: 14,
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
  backBtnText: {
    fontSize: 20,
    color: '#0f172a',
    fontWeight: '700',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  container: {
    padding: 20,
    paddingBottom: 40,
  },
  stepBanner: {
    backgroundColor: '#eff6ff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#dbeafe',
  },
  stepBadge: {
    backgroundColor: '#2563eb',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 8,
  },
  stepBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  stepTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e3a8a',
    marginBottom: 4,
  },
  stepSubtitle: {
    fontSize: 13,
    color: '#3b82f6',
    lineHeight: 18,
  },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    marginBottom: 24,
  },
  inputGroup: {
    marginBottom: 18,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 8,
  },
  required: {
    color: '#ef4444',
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0f172a',
  },
  textArea: {
    height: 84,
  },
  dateSection: {
    marginTop: 4,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  datePickerBtn: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    padding: 12,
  },
  datePickerBtnActive: {
    borderColor: '#2563eb',
    backgroundColor: '#eff6ff',
  },
  datePickerLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '500',
    marginBottom: 4,
  },
  datePickerLabelActive: {
    color: '#2563eb',
    fontWeight: '700',
  },
  datePickerValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  dateArrow: {
    fontSize: 16,
    color: '#94a3b8',
    fontWeight: '700',
  },
  inlinePickerContainer: {
    marginTop: 12,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#bfdbfe',
    paddingTop: 10,
    paddingBottom: 4,
    paddingHorizontal: 0,
    marginHorizontal: -8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerHeader: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  pickerWrapper: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1e3a8a',
  },
  pickerCloseBtn: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
  },
  pickerCloseBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  durationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
    gap: 10,
  },
  durationIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#eff6ff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  durationTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  durationSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
    lineHeight: 16,
  },
  submitBtn: {
    backgroundColor: '#2563eb',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
});
