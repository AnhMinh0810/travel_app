// ============================================================================
// itinerary-algorithm.types.ts
// Định nghĩa tất cả kiểu dữ liệu cho thuật toán lập lịch trình tự động
// ============================================================================

// ────────────────────────────────────────────────────────────────────────────
// INPUT TYPES
// ────────────────────────────────────────────────────────────────────────────

/** Một địa điểm du lịch do người dùng nhập vào */
export interface Destination {
  id: string;
  name: string;
  lat: number;                      // Vĩ độ (latitude)
  lng: number;                      // Kinh độ (longitude)
  estimatedDurationMinutes: number; // Thời gian tham quan ước tính (phút)
  openTime: string;                 // Giờ mở cửa, định dạng "HH:MM"
  closeTime: string;                // Giờ đóng cửa, định dạng "HH:MM"
  cost: number;                     // Chi phí vào cửa (VND)
}

/** Tọa độ điểm xuất phát (khách sạn) */
export interface StartLocation {
  lat: number;
  lng: number;
  name?: string;
}

/** Cấu hình khung thời gian hoạt động trong ngày */
export interface DayConfig {
  dayStartTime: string;  // Default "08:00"
  dayEndTime: string;    // Default "21:00"
  lunchBreakStart: string;  // Default "12:00"
  lunchBreakEnd: string;    // Default "13:00"
  dinnerBreakStart: string; // Default "18:30"
  dinnerBreakEnd: string;   // Default "19:30"
}

/** Toàn bộ đầu vào của bài toán */
export interface ItineraryInput {
  destinations: Destination[];
  numberOfDays: number;
  startLocation: StartLocation;
  dayConfig?: Partial<DayConfig>;
  averageSpeedKmh?: number; // Vận tốc di chuyển trung bình, mặc định 30 km/h
}

// ────────────────────────────────────────────────────────────────────────────
// OUTPUT TYPES
// ────────────────────────────────────────────────────────────────────────────

/** Một hoạt động cụ thể trong lịch trình */
export interface ScheduledActivity {
  destination: Destination;
  startTime: string;                      // "HH:MM"
  endTime: string;                        // "HH:MM"
  travelTimeFromPreviousMinutes: number;  // Thời gian đi từ điểm trước
  travelDistanceFromPreviousKm: number;   // Khoảng cách từ điểm trước (km)
  orderIndex: number;                     // Thứ tự trong ngày
  isOpenAtScheduledTime: boolean;         // Có mở cửa đúng giờ đến không?
  note?: string;                          // Ghi chú (ví dụ: cảnh báo giờ đóng cửa)
}

/** Khoảng nghỉ (ăn trưa / ăn tối) */
export interface BreakSlot {
  type: 'LUNCH' | 'DINNER';
  startTime: string;
  endTime: string;
}

/** Kết quả lịch trình của 1 ngày */
export interface DayItinerary {
  dayNumber: number;
  date?: string;                          // Ngày cụ thể nếu có
  activities: ScheduledActivity[];
  breaks: BreakSlot[];
  totalTravelDistanceKm: number;          // Tổng quãng đường di chuyển
  totalTravelTimeMinutes: number;         // Tổng thời gian di chuyển
  totalVisitTimeMinutes: number;          // Tổng thời gian tham quan
  totalCost: number;                      // Tổng chi phí ngày đó
  warnings: string[];                     // Cảnh báo (quá tải, giờ đóng cửa...)
}

/** Đầu ra hoàn chỉnh của thuật toán */
export interface ItineraryResult {
  days: DayItinerary[];
  summary: {
    totalDestinations: number;
    totalTravelDistanceKm: number;
    totalTravelTimeMinutes: number;
    totalCost: number;
    algorithmsUsed: string[];
    computationTimeMs: number;
  };
  unscheduledDestinations: Destination[]; // Địa điểm không vào được lịch
}

// ────────────────────────────────────────────────────────────────────────────
// INTERNAL ALGORITHM TYPES
// ────────────────────────────────────────────────────────────────────────────

/** Centroid dùng trong K-Means Clustering */
export interface Centroid {
  lat: number;
  lng: number;
}

/** Kết quả phân cụm */
export interface ClusterResult {
  clusters: Destination[][];  // clusters[i] = danh sách địa điểm của ngày i
  centroids: Centroid[];
  iterations: number;
}
