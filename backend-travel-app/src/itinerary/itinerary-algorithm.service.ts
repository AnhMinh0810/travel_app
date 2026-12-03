// ============================================================================
// itinerary-algorithm.service.ts
//
// ItineraryAlgorithmService: Thuật toán lập lịch trình du lịch tự động
//
// Kiến trúc giải thuật gồm 3 tầng:
//   TẦNG 1 — Spatial Clustering  : K-Means phân cụm địa lý theo khoảng cách Haversine
//   TẦNG 2 — Route Optimization  : Nearest Neighbor TSP + cải tiến 2-Opt Swap
//   TẦNG 3 — Time-Slot Allocation: Phân bổ mốc giờ với ràng buộc giờ mở cửa & nghỉ trưa/tối
// ============================================================================

import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import {
  Destination,
  StartLocation,
  DayConfig,
  ItineraryInput,
  ItineraryResult,
  DayItinerary,
  ScheduledActivity,
  BreakSlot,
  ClusterResult,
  Centroid,
} from './itinerary-algorithm.types.js';

// ────────────────────────────────────────────────────────────────────────────
// Constants
// ────────────────────────────────────────────────────────────────────────────

const EARTH_RADIUS_KM = 6371;
const DEFAULT_SPEED_KMH = 30;
const DEFAULT_DAY_CONFIG: DayConfig = {
  dayStartTime: '08:00',
  dayEndTime: '21:00',
  lunchBreakStart: '12:00',
  lunchBreakEnd: '13:00',
  dinnerBreakStart: '18:30',
  dinnerBreakEnd: '19:30',
};

// ────────────────────────────────────────────────────────────────────────────
// Service
// ────────────────────────────────────────────────────────────────────────────

@Injectable()
export class ItineraryAlgorithmService {
  private readonly logger = new Logger(ItineraryAlgorithmService.name);

  // ==========================================================================
  // PUBLIC ENTRY POINT
  // ==========================================================================

  /**
   * Điểm vào chính của thuật toán.
   * Nhận đầu vào và trả về lịch trình đã được tối ưu hóa.
   */
  generateItinerary(input: ItineraryInput): ItineraryResult {
    const startTime = Date.now();
    const {
      destinations,
      numberOfDays,
      startLocation,
      dayConfig: userDayConfig,
      averageSpeedKmh = DEFAULT_SPEED_KMH,
    } = input;

    // ── Validate đầu vào ────────────────────────────────────────────────────
    this.validateInput(input);

    const dayConfig: DayConfig = { ...DEFAULT_DAY_CONFIG, ...userDayConfig };
    const algorithmsUsed: string[] = [];

    this.logger.log(
      `Bắt đầu tạo lịch trình: ${destinations.length} địa điểm, ${numberOfDays} ngày`,
    );

    // =======================================================================
    // TẦNG 1: SPATIAL CLUSTERING (K-Means dựa trên Haversine)
    // Mục tiêu: Nhóm các địa điểm gần nhau vào cùng một ngày để tối thiểu
    //           quãng đường di chuyển liên ngày.
    // =======================================================================
    let clusters: Destination[][];

    if (destinations.length <= numberOfDays) {
      // Edge case: Mỗi ngày 1 địa điểm hoặc ít hơn
      clusters = destinations.map((d) => [d]);
      // Pad thêm ngày rỗng nếu destinations < numberOfDays
      while (clusters.length < numberOfDays) clusters.push([]);
      algorithmsUsed.push('Direct Assignment (Trivial Case)');
    } else {
      const clusterResult = this.kMeansClustering(destinations, numberOfDays);
      clusters = clusterResult.clusters;
      algorithmsUsed.push(
        `K-Means Clustering (${clusterResult.iterations} iterations)`,
      );
    }

    // =======================================================================
    // TẦNG 2: ROUTE OPTIMIZATION (TSP với Nearest Neighbor + 2-Opt Swap)
    // Mục tiêu: Trong mỗi cluster (ngày), sắp xếp thứ tự tham quan sao cho
    //           tổng quãng đường di chuyển là ngắn nhất có thể.
    // =======================================================================
    const optimizedRoutes = clusters.map((clusterDests, dayIndex) => {
      if (clusterDests.length === 0) return [];
      if (clusterDests.length === 1) return clusterDests;

      // Nearest Neighbor để lấy lời giải ban đầu
      let route = this.nearestNeighborTSP(clusterDests, startLocation);

      // 2-Opt Swap để cải thiện lời giải
      route = this.twoOptSwap(route, startLocation);

      this.logger.debug(
        `Ngày ${dayIndex + 1}: Tối ưu route cho ${clusterDests.length} điểm`,
      );
      return route;
    });

    algorithmsUsed.push('Nearest Neighbor Heuristic (TSP)');
    algorithmsUsed.push('2-Opt Local Search');

    // =======================================================================
    // TẦNG 3: TIME-SLOT ALLOCATION
    // Mục tiêu: Gán mốc thời gian cụ thể cho từng hoạt động trong ngày,
    //           tính đến giờ mở/đóng cửa, nghỉ trưa/tối, và vận tốc di chuyển.
    // =======================================================================
    algorithmsUsed.push('Greedy Time-Slot Allocation');

    const unscheduled: Destination[] = [];
    const days: DayItinerary[] = optimizedRoutes.map((route, idx) =>
      this.allocateTimeSlots(
        route,
        idx + 1,
        startLocation,
        dayConfig,
        averageSpeedKmh,
        unscheduled,
      ),
    );

    const computationTimeMs = Date.now() - startTime;

    // =======================================================================
    // TỔNG HỢP KẾT QUẢ
    // =======================================================================
    const summary = {
      totalDestinations: destinations.length,
      totalTravelDistanceKm: parseFloat(
        days.reduce((s, d) => s + d.totalTravelDistanceKm, 0).toFixed(2),
      ),
      totalTravelTimeMinutes: days.reduce(
        (s, d) => s + d.totalTravelTimeMinutes,
        0,
      ),
      totalCost: days.reduce((s, d) => s + d.totalCost, 0),
      algorithmsUsed,
      computationTimeMs,
    };

    this.logger.log(
      `Hoàn thành trong ${computationTimeMs}ms | ` +
        `Tổng quãng đường: ${summary.totalTravelDistanceKm} km`,
    );

    return { days, summary, unscheduledDestinations: unscheduled };
  }

  // ==========================================================================
  // TẦNG 1: K-MEANS CLUSTERING
  // ==========================================================================

  /**
   * Thuật toán K-Means phân cụm địa lý.
   *
   * TƯ DUY THUẬT TOÁN:
   * 1. Khởi tạo K centroids bằng phương pháp K-Means++ (chọn centroid xa nhau
   *    nhất để hội tụ nhanh, tránh local optima xấu).
   * 2. Gán mỗi địa điểm vào cụm có centroid gần nhất (Haversine distance).
   * 3. Tính lại centroid mỗi cụm = trung bình cộng tọa độ các thành viên.
   * 4. Lặp bước 2–3 cho đến khi các cụm không thay đổi (hội tụ) hoặc đạt
   *    số vòng lặp tối đa (maxIterations = 100).
   *
   * Độ phức tạp: O(N × K × I) trong đó I là số vòng lặp hội tụ.
   */
  private kMeansClustering(
    destinations: Destination[],
    k: number,
  ): ClusterResult {
    const maxIterations = 100;
    let centroids = this.initCentroidsKMeansPlusPlus(destinations, k);
    let prevAssignments: number[] = new Array(destinations.length).fill(-1);
    let iterations = 0;

    for (let iter = 0; iter < maxIterations; iter++) {
      iterations = iter + 1;

      // Bước ASSIGN: Gán mỗi điểm vào centroid gần nhất
      const assignments = destinations.map((dest) =>
        this.findNearestCentroidIndex(dest, centroids),
      );

      // Kiểm tra hội tụ: Nếu không có điểm nào đổi cụm → dừng
      const converged = assignments.every(
        (a, i) => a === prevAssignments[i],
      );
      if (converged) break;

      prevAssignments = assignments;

      // Bước UPDATE: Tính lại centroid mỗi cụm
      const newCentroids: Centroid[] = Array.from({ length: k }, (_, ci) => {
        const members = destinations.filter((_, di) => assignments[di] === ci);
        if (members.length === 0) {
          // Cụm rỗng: giữ nguyên centroid cũ (tránh NaN)
          return centroids[ci];
        }
        return {
          lat: members.reduce((s, d) => s + d.lat, 0) / members.length,
          lng: members.reduce((s, d) => s + d.lng, 0) / members.length,
        };
      });
      centroids = newCentroids;
    }

    // Tổng hợp kết quả phân cụm
    const clusters: Destination[][] = Array.from({ length: k }, () => []);
    destinations.forEach((dest, di) => {
      clusters[prevAssignments[di] === -1 ? 0 : prevAssignments[di]].push(
        dest,
      );
    });

    // Cân bằng tải: Phân phối lại nếu có cụm quá rỗng
    this.balanceClusters(clusters, k);

    return { clusters, centroids, iterations };
  }

  /**
   * Khởi tạo centroids bằng K-Means++ để cải thiện hội tụ.
   *
   * TƯ DUY: Chọn centroid thứ nhất ngẫu nhiên. Mỗi centroid tiếp theo được
   * chọn theo xác suất tỉ lệ thuận với bình phương khoảng cách tới centroid
   * gần nhất đã chọn → Đảm bảo các centroids ban đầu nằm xa nhau.
   */
  private initCentroidsKMeansPlusPlus(
    destinations: Destination[],
    k: number,
  ): Centroid[] {
    const centroids: Centroid[] = [];
    const n = destinations.length;

    // Chọn centroid đầu tiên ngẫu nhiên
    const firstIdx = Math.floor(Math.random() * n);
    centroids.push({ lat: destinations[firstIdx].lat, lng: destinations[firstIdx].lng });

    // Chọn k-1 centroids tiếp theo
    for (let c = 1; c < k; c++) {
      // Tính khoảng cách bình phương từ mỗi điểm đến centroid gần nhất đã chọn
      const distances = destinations.map((dest) => {
        const minDist = Math.min(
          ...centroids.map((cen) => this.haversineKm(dest.lat, dest.lng, cen.lat, cen.lng)),
        );
        return minDist * minDist; // Bình phương để ưu tiên các điểm xa hơn
      });

      // Lấy mẫu theo xác suất tỉ lệ thuận với distance²
      const totalDist = distances.reduce((s, d) => s + d, 0);
      let rand = Math.random() * totalDist;
      let chosenIdx = 0;
      for (let i = 0; i < n; i++) {
        rand -= distances[i];
        if (rand <= 0) {
          chosenIdx = i;
          break;
        }
      }
      centroids.push({ lat: destinations[chosenIdx].lat, lng: destinations[chosenIdx].lng });
    }

    return centroids;
  }

  /** Tìm index centroid gần nhất với một địa điểm */
  private findNearestCentroidIndex(dest: Destination, centroids: Centroid[]): number {
    let minDist = Infinity;
    let minIdx = 0;
    centroids.forEach((cen, i) => {
      const d = this.haversineKm(dest.lat, dest.lng, cen.lat, cen.lng);
      if (d < minDist) {
        minDist = d;
        minIdx = i;
      }
    });
    return minIdx;
  }

  /**
   * Cân bằng tải giữa các cụm: Nếu một cụm quá rỗng, lấy địa điểm từ
   * cụm đông nhất để chuyển sang. Đảm bảo mỗi ngày có ít nhất 1 địa điểm
   * (trừ khi tổng số destinations < numberOfDays).
   */
  private balanceClusters(clusters: Destination[][], k: number): void {
    const totalDests = clusters.reduce((s, c) => s + c.length, 0);
    if (totalDests < k) return; // Không đủ địa điểm để cân bằng

    for (let i = 0; i < k; i++) {
      if (clusters[i].length === 0) {
        // Tìm cụm có nhiều điểm nhất
        const maxClusterIdx = clusters.reduce(
          (maxIdx, cl, idx) => (cl.length > clusters[maxIdx].length ? idx : maxIdx),
          0,
        );
        if (clusters[maxClusterIdx].length > 1) {
          // Di chuyển điểm cuối cùng sang cụm rỗng
          const moved = clusters[maxClusterIdx].pop()!;
          clusters[i].push(moved);
        }
      }
    }
  }

  // ==========================================================================
  // TẦNG 2A: NEAREST NEIGHBOR TSP HEURISTIC
  // ==========================================================================

  /**
   * Thuật toán Nearest Neighbor để giải bài toán TSP.
   *
   * TƯ DUY THUẬT TOÁN:
   * 1. Bắt đầu từ điểm xuất phát (startLocation).
   * 2. Luôn chọn địa điểm CHƯA THĂM gần nhất làm điểm tiếp theo.
   * 3. Lặp đến khi tất cả địa điểm đều được thăm.
   *
   * Đây là giải thuật Greedy O(N²) cho TSP. Kết quả đạt ~20-25% so với
   * optimal nhưng chạy rất nhanh, phù hợp với N nhỏ (<15 điểm/ngày).
   */
  private nearestNeighborTSP(
    destinations: Destination[],
    start: StartLocation,
  ): Destination[] {
    if (destinations.length === 0) return [];

    const unvisited = new Set(destinations.map((_, i) => i));
    const route: Destination[] = [];
    let currentLat = start.lat;
    let currentLng = start.lng;

    while (unvisited.size > 0) {
      let nearestIdx = -1;
      let nearestDist = Infinity;

      for (const idx of unvisited) {
        const dist = this.haversineKm(
          currentLat, currentLng,
          destinations[idx].lat, destinations[idx].lng,
        );
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestIdx = idx;
        }
      }

      unvisited.delete(nearestIdx);
      route.push(destinations[nearestIdx]);
      currentLat = destinations[nearestIdx].lat;
      currentLng = destinations[nearestIdx].lng;
    }

    return route;
  }

  // ==========================================================================
  // TẦNG 2B: 2-OPT SWAP (CẢI TIẾN LOCAL SEARCH)
  // ==========================================================================

  /**
   * Thuật toán 2-Opt để cải thiện lời giải Nearest Neighbor.
   *
   * TƯ DUY THUẬT TOÁN:
   * 2-Opt hoạt động bằng cách thử "gỡ" 2 cạnh bất kỳ trên hành trình và
   * "nối" lại theo cách khác. Nếu cách nối mới ngắn hơn → chấp nhận.
   *
   * Ví dụ minh họa:
   *   Hành trình cũ:  A → B → C → D → E → F
   *   Thử 2-opt cắt cạnh (B,C) và (E,F):
   *   Hành trình mới: A → B → E → D → C → F
   *   (Đoạn [C..E] được đảo ngược)
   *
   * Lặp đến khi không còn cải thiện được nữa (local optimum).
   * Độ phức tạp: O(N² × iterations). Với N≤15/ngày, rất nhanh.
   */
  private twoOptSwap(route: Destination[], start: StartLocation): Destination[] {
    if (route.length < 3) return route;

    let improved = true;
    let bestRoute = [...route];
    let bestDistance = this.calculateTotalRouteDistance(bestRoute, start);

    while (improved) {
      improved = false;
      for (let i = 0; i < bestRoute.length - 1; i++) {
        for (let j = i + 2; j < bestRoute.length; j++) {
          // Tạo route mới bằng cách đảo đoạn [i+1 .. j]
          const newRoute = [
            ...bestRoute.slice(0, i + 1),
            ...bestRoute.slice(i + 1, j + 1).reverse(),
            ...bestRoute.slice(j + 1),
          ];

          const newDistance = this.calculateTotalRouteDistance(newRoute, start);

          if (newDistance < bestDistance - 0.001) { // Ngưỡng 1m để tránh floating-point jitter
            bestDistance = newDistance;
            bestRoute = newRoute;
            improved = true;
          }
        }
      }
    }

    return bestRoute;
  }

  /**
   * Tính tổng khoảng cách của một hành trình (từ start qua toàn bộ route).
   */
  private calculateTotalRouteDistance(
    route: Destination[],
    start: StartLocation,
  ): number {
    if (route.length === 0) return 0;
    let total = this.haversineKm(start.lat, start.lng, route[0].lat, route[0].lng);
    for (let i = 0; i < route.length - 1; i++) {
      total += this.haversineKm(
        route[i].lat, route[i].lng,
        route[i + 1].lat, route[i + 1].lng,
      );
    }
    return total;
  }

  // ==========================================================================
  // TẦNG 3: TIME-SLOT ALLOCATION (PHÂN BỔ MỐC THỜI GIAN)
  // ==========================================================================

  /**
   * Phân bổ mốc giờ hợp lý cho từng hoạt động trong một ngày.
   *
   * TƯ DUY THUẬT TOÁN (Greedy Forward Scheduling):
   * 1. Bắt đầu từ giờ khởi hành (dayStartTime).
   * 2. Với mỗi điểm đến theo thứ tự route đã tối ưu:
   *    a. Tính thời gian di chuyển từ điểm trước = dist / speed × 60 (phút)
   *    b. Tính giờ đến = giờ kết thúc điểm trước + thời gian di chuyển
   *    c. Kiểm tra va chạm với khung nghỉ trưa / tối → đẩy lùi nếu trùng
   *    d. Kiểm tra địa điểm có mở cửa không → ghi cảnh báo nếu vi phạm
   *    e. Kiểm tra có vượt dayEndTime không → đưa vào danh sách unscheduled
   *    f. Gán startTime, endTime; cập nhật currentTime và currentLocation
   */
  private allocateTimeSlots(
    route: Destination[],
    dayNumber: number,
    startLocation: StartLocation,
    dayConfig: DayConfig,
    speedKmh: number,
    unscheduled: Destination[],
  ): DayItinerary {
    const activities: ScheduledActivity[] = [];
    const breaks: BreakSlot[] = [];
    const warnings: string[] = [];
    let totalTravelDistanceKm = 0;
    let totalTravelTimeMinutes = 0;

    const dayEndMins = this.timeToMins(dayConfig.dayEndTime);
    const lunchStart = this.timeToMins(dayConfig.lunchBreakStart);
    const lunchEnd = this.timeToMins(dayConfig.lunchBreakEnd);
    const dinnerStart = this.timeToMins(dayConfig.dinnerBreakStart);
    const dinnerEnd = this.timeToMins(dayConfig.dinnerBreakEnd);

    let currentTimeMins = this.timeToMins(dayConfig.dayStartTime);
    let currentLat = startLocation.lat;
    let currentLng = startLocation.lng;
    let lunchInserted = false;
    let dinnerInserted = false;

    for (let i = 0; i < route.length; i++) {
      const dest = route[i];

      // ── (a) Tính khoảng cách & thời gian di chuyển ─────────────────────
      const distKm = this.haversineKm(currentLat, currentLng, dest.lat, dest.lng);
      const travelMins = Math.ceil((distKm / speedKmh) * 60);

      let arrivalMins = currentTimeMins + travelMins;

      // ── (b) Kiểm tra & chèn nghỉ TRƯA nếu cần ──────────────────────────
      if (!lunchInserted && arrivalMins >= lunchStart && arrivalMins < lunchEnd) {
        // Giờ đến rơi vào khung ăn trưa → đẩy đến sau ăn trưa
        arrivalMins = lunchEnd;
        lunchInserted = true;
        breaks.push({
          type: 'LUNCH',
          startTime: dayConfig.lunchBreakStart,
          endTime: dayConfig.lunchBreakEnd,
        });
      } else if (!lunchInserted && currentTimeMins < lunchStart && arrivalMins > lunchEnd) {
        // Giờ đến vượt qua cả khung ăn trưa → chèn break ngầm, không ảnh hưởng lịch
        lunchInserted = true;
        breaks.push({
          type: 'LUNCH',
          startTime: dayConfig.lunchBreakStart,
          endTime: dayConfig.lunchBreakEnd,
        });
      }

      // ── (b') Kiểm tra & chèn nghỉ TỐI nếu cần ──────────────────────────
      if (!dinnerInserted && arrivalMins >= dinnerStart && arrivalMins < dinnerEnd) {
        arrivalMins = dinnerEnd;
        dinnerInserted = true;
        breaks.push({
          type: 'DINNER',
          startTime: dayConfig.dinnerBreakStart,
          endTime: dayConfig.dinnerBreakEnd,
        });
      } else if (!dinnerInserted && currentTimeMins < dinnerStart && arrivalMins > dinnerEnd) {
        dinnerInserted = true;
        breaks.push({
          type: 'DINNER',
          startTime: dayConfig.dinnerBreakStart,
          endTime: dayConfig.dinnerBreakEnd,
        });
      }

      // ── (c) Kiểm tra vượt giờ cuối ngày ────────────────────────────────
      const endVisitMins = arrivalMins + dest.estimatedDurationMinutes;
      if (arrivalMins >= dayEndMins) {
        unscheduled.push(dest);
        warnings.push(
          `"${dest.name}" không thể xếp vào Ngày ${dayNumber} (quá ${dayConfig.dayEndTime}). ` +
          `Đề xuất chuyển sang ngày hôm sau.`,
        );
        continue; // Bỏ qua địa điểm này
      }

      // ── (d) Kiểm tra giờ mở cửa ─────────────────────────────────────────
      const openMins = this.timeToMins(dest.openTime);
      const closeMins = this.timeToMins(dest.closeTime);
      let isOpen = true;
      let note: string | undefined;

      if (arrivalMins < openMins) {
        // Đến trước giờ mở cửa → chờ
        const waitMins = openMins - arrivalMins;
        arrivalMins = openMins;
        note = `Chờ ${waitMins} phút vì địa điểm mở cửa lúc ${dest.openTime}`;
        warnings.push(`Ngày ${dayNumber}: ${note} — "${dest.name}"`);
      }

      if (arrivalMins >= closeMins) {
        // Đến sau giờ đóng cửa
        isOpen = false;
        note = `⚠️ Địa điểm đóng cửa lúc ${dest.closeTime}, đến lúc ${this.minsToTime(arrivalMins)}`;
        warnings.push(`Ngày ${dayNumber}: ${note} — "${dest.name}"`);
      }

      // ── (e) Gán startTime và endTime ─────────────────────────────────────
      const actualEndMins = Math.min(arrivalMins + dest.estimatedDurationMinutes, dayEndMins);

      activities.push({
        destination: dest,
        startTime: this.minsToTime(arrivalMins),
        endTime: this.minsToTime(actualEndMins),
        travelTimeFromPreviousMinutes: travelMins,
        travelDistanceFromPreviousKm: parseFloat(distKm.toFixed(3)),
        orderIndex: i + 1,
        isOpenAtScheduledTime: isOpen,
        note,
      });

      // Cập nhật state cho điểm tiếp theo
      totalTravelDistanceKm += distKm;
      totalTravelTimeMinutes += travelMins;
      currentTimeMins = actualEndMins;
      currentLat = dest.lat;
      currentLng = dest.lng;

      // Auto-insert lunch/dinner nếu thời gian tiếp theo sẽ qua khung break
      if (!lunchInserted && currentTimeMins >= lunchStart) {
        lunchInserted = true;
        breaks.push({ type: 'LUNCH', startTime: dayConfig.lunchBreakStart, endTime: dayConfig.lunchBreakEnd });
      }
      if (!dinnerInserted && currentTimeMins >= dinnerStart) {
        dinnerInserted = true;
        breaks.push({ type: 'DINNER', startTime: dayConfig.dinnerBreakStart, endTime: dayConfig.dinnerBreakEnd });
      }
    }

    return {
      dayNumber,
      activities,
      breaks,
      totalTravelDistanceKm: parseFloat(totalTravelDistanceKm.toFixed(2)),
      totalTravelTimeMinutes,
      totalVisitTimeMinutes: activities.reduce(
        (s, a) => s + a.destination.estimatedDurationMinutes, 0,
      ),
      totalCost: activities.reduce((s, a) => s + a.destination.cost, 0),
      warnings,
    };
  }

  // ==========================================================================
  // UTILITY: HAVERSINE DISTANCE FORMULA
  // ==========================================================================

  /**
   * Công thức Haversine tính khoảng cách thực tế giữa 2 điểm trên mặt cầu Trái Đất.
   *
   * CÔNG THỨC:
   *   a = sin²(Δlat/2) + cos(lat1) × cos(lat2) × sin²(Δlng/2)
   *   c = 2 × atan2(√a, √(1-a))
   *   d = R × c         (R = 6371 km)
   *
   * Độ chính xác: ~0.5% so với khoảng cách thực (đủ dùng cho ứng dụng du lịch).
   *
   * @returns Khoảng cách tính bằng km
   */
  haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;

    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;

    return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // ==========================================================================
  // UTILITY: TIME HELPERS
  // ==========================================================================

  /** Chuyển chuỗi "HH:MM" thành số phút từ đầu ngày */
  private timeToMins(time: string): number {
    const [h, m] = time.split(':').map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
  }

  /** Chuyển số phút từ đầu ngày thành chuỗi "HH:MM" */
  minsToTime(totalMins: number): string {
    const clamped = Math.max(0, Math.min(totalMins, 23 * 60 + 59));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  // ==========================================================================
  // VALIDATION
  // ==========================================================================

  private validateInput(input: ItineraryInput): void {
    const { destinations, numberOfDays, startLocation } = input;

    if (!destinations || destinations.length === 0) {
      throw new BadRequestException('Danh sách địa điểm không được rỗng.');
    }
    if (numberOfDays < 1 || numberOfDays > 30) {
      throw new BadRequestException('Số ngày phải từ 1 đến 30.');
    }
    if (!startLocation?.lat || !startLocation?.lng) {
      throw new BadRequestException('Tọa độ điểm xuất phát không hợp lệ.');
    }

    for (const dest of destinations) {
      if (dest.estimatedDurationMinutes <= 0) {
        throw new BadRequestException(
          `Địa điểm "${dest.name}" có thời gian tham quan không hợp lệ.`,
        );
      }
      const open = this.timeToMins(dest.openTime);
      const close = this.timeToMins(dest.closeTime);
      if (close <= open) {
        throw new BadRequestException(
          `Địa điểm "${dest.name}" có closeTime <= openTime (${dest.openTime} - ${dest.closeTime}).`,
        );
      }
    }
  }
}
