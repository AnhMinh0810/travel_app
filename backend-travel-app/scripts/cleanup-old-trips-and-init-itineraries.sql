-- ============================================================
-- SCRIPT: DỌN DẸP DATABASE CŨ (ĐÀ LẠT) & KHỞI TẠO HỆ THỐNG LỊCH TRÌNH MỚI
-- Copy toàn bộ nội dung này và bấm RUN trên Supabase SQL Editor
-- ============================================================

-- ── BƯỚC 1: XÓA CÁC BẢNG CŨ CỦA CHUYẾN ĐI ĐÀ LẠT ──────────────────────────
DROP TABLE IF EXISTS public.journal_media CASCADE;
DROP TABLE IF EXISTS public.journals CASCADE;
DROP TABLE IF EXISTS public.expenses CASCADE;
DROP TABLE IF EXISTS public.trip_items CASCADE;
DROP TABLE IF EXISTS public.trip_days CASCADE;
DROP TABLE IF EXISTS public.trips CASCADE;
DROP TABLE IF EXISTS public.locations CASCADE;

-- ── BƯỚC 2: TẠO CÁC BẢNG CHO HỆ THỐNG LẬP LỊCH TRÌNH MỚI ──────────────────

-- 1. Bảng itineraries (Lịch trình tổng thể)
CREATE TABLE IF NOT EXISTS public.itineraries (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title            VARCHAR(255) NOT NULL,
  start_date       DATE NOT NULL,
  end_date         DATE NOT NULL,
  estimated_budget DECIMAL(12, 2) DEFAULT 0,
  privacy          VARCHAR(50) DEFAULT 'private' CHECK (privacy IN ('private', 'public', 'shared')),
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT check_dates CHECK (end_date >= start_date)
);

-- 2. Bảng day_plans (Các ngày chi tiết trong lịch trình)
CREATE TABLE IF NOT EXISTS public.day_plans (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  itinerary_id UUID NOT NULL REFERENCES public.itineraries(id) ON DELETE CASCADE,
  day_number   INT NOT NULL,
  date         DATE NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_itinerary_day UNIQUE (itinerary_id, day_number)
);

-- 3. Bảng destinations (Danh mục địa điểm du lịch & tọa độ)
CREATE TABLE IF NOT EXISTS public.destinations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(255) NOT NULL,
  address       TEXT,
  latitude      DECIMAL(10, 7) NOT NULL,
  longitude     DECIMAL(10, 7) NOT NULL,
  category      VARCHAR(100) DEFAULT 'ATTRACTION',
  opening_hours JSONB DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Bảng activities (Từng mốc hoạt động cụ thể theo ngày)
CREATE TABLE IF NOT EXISTS public.activities (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_plan_id    UUID NOT NULL REFERENCES public.day_plans(id) ON DELETE CASCADE,
  destination_id UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
  start_time     TIME,
  end_time       TIME,
  order_index    INT NOT NULL DEFAULT 0,
  cost           DECIMAL(12, 2) DEFAULT 0,
  note           TEXT,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ── BƯỚC 3: TỐI ƯU TRUY VẤN BẰNG INDEXES ────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_itineraries_user_id ON public.itineraries(user_id);
CREATE INDEX IF NOT EXISTS idx_day_plans_itinerary_id ON public.day_plans(itinerary_id);
CREATE INDEX IF NOT EXISTS idx_activities_day_plan_id ON public.activities(day_plan_id);
CREATE INDEX IF NOT EXISTS idx_activities_destination_id ON public.activities(destination_id);

-- ── BƯỚC 4: TRIGGER TỰ ĐỘNG CẬP NHẬT UPDATED_AT ─────────────────────────────
CREATE OR REPLACE FUNCTION public.set_itinerary_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_itineraries_updated_at ON public.itineraries;
CREATE TRIGGER trg_itineraries_updated_at
  BEFORE UPDATE ON public.itineraries
  FOR EACH ROW EXECUTE FUNCTION public.set_itinerary_updated_at();

DROP TRIGGER IF EXISTS trg_day_plans_updated_at ON public.day_plans;
CREATE TRIGGER trg_day_plans_updated_at
  BEFORE UPDATE ON public.day_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_itinerary_updated_at();

DROP TRIGGER IF EXISTS trg_activities_updated_at ON public.activities;
CREATE TRIGGER trg_activities_updated_at
  BEFORE UPDATE ON public.activities
  FOR EACH ROW EXECUTE FUNCTION public.set_itinerary_updated_at();

-- ── BƯỚC 5: TỰ ĐỘNG TẠO 1 LỊCH TRÌNH MẪU ĐỂ TEST NGAY TRÊN APP ─────────────
DO $$
DECLARE
  v_user_id UUID;
  v_itin_id UUID := gen_random_uuid();
  v_day1_id UUID := gen_random_uuid();
  v_day2_id UUID := gen_random_uuid();
  v_day3_id UUID := gen_random_uuid();
  v_dest1 UUID := gen_random_uuid();
  v_dest2 UUID := gen_random_uuid();
  v_dest3 UUID := gen_random_uuid();
  v_dest4 UUID := gen_random_uuid();
  v_dest5 UUID := gen_random_uuid();
  v_dest6 UUID := gen_random_uuid();
BEGIN
  -- Lấy user đầu tiên trong bảng users
  SELECT id INTO v_user_id FROM public.users LIMIT 1;

  IF v_user_id IS NOT NULL THEN
    -- 1. Thêm lịch trình mới
    INSERT INTO public.itineraries (id, user_id, title, start_date, end_date, estimated_budget, privacy)
    VALUES (v_itin_id, v_user_id, 'Khám phá Đà Nẵng - Hội An 3N2Đ', CURRENT_DATE, CURRENT_DATE + INTERVAL '2 days', 6500000, 'public');

    -- 2. Thêm 3 ngày
    INSERT INTO public.day_plans (id, itinerary_id, day_number, date)
    VALUES
      (v_day1_id, v_itin_id, 1, CURRENT_DATE),
      (v_day2_id, v_itin_id, 2, CURRENT_DATE + INTERVAL '1 day'),
      (v_day3_id, v_itin_id, 3, CURRENT_DATE + INTERVAL '2 days');

    -- 3. Thêm các điểm đến mẫu
    INSERT INTO public.destinations (id, name, address, latitude, longitude, category)
    VALUES
      (v_dest1, 'Mì Quảng Bếp Trang', '441 Ông Ích Khiêm, Hải Châu, Đà Nẵng', 16.0625, 108.2141, 'FOOD'),
      (v_dest2, 'Cầu Rồng & Cá Chép Hóa Rồng', 'Nguyễn Văn Linh, Phước Ninh, Hải Châu', 16.0612, 108.2272, 'ATTRACTION'),
      (v_dest3, 'Bán đảo Sơn Trà & Chùa Linh Ứng', 'Hoàng Sa, Thọ Quang, Sơn Trà', 16.1009, 108.2778, 'ATTRACTION'),
      (v_dest4, 'Sun World Bà Nà Hills - Cầu Vàng', 'Hòa Ninh, Hòa Vang, Đà Nẵng', 15.9958, 107.9965, 'ATTRACTION'),
      (v_dest5, 'Phố Cổ Hội An', 'Minh An, Hội An, Quảng Nam', 15.8801, 108.3380, 'ATTRACTION'),
      (v_dest6, 'Chợ Hàn Đà Nẵng', '119 Trần Phú, Hải Châu 1', 16.0682, 108.2244, 'SHOPPING');

    -- 4. Thêm các mốc hoạt động
    INSERT INTO public.activities (day_plan_id, destination_id, start_time, end_time, order_index, cost, note)
    VALUES
      (v_day1_id, v_dest1, '08:00', '09:30', 0, 45000, 'Ăn mì quảng ếch đặc sản'),
      (v_day1_id, v_dest2, '10:00', '12:00', 1, 0, 'Chụp ảnh biểu tượng Đà Nẵng'),
      (v_day1_id, v_dest3, '14:30', '17:00', 2, 0, 'Ngắm tượng Phật Bà 67m'),
      (v_day2_id, v_dest4, '09:00', '12:30', 0, 350000, 'Đi cáp treo & check-in Cầu Vàng'),
      (v_day2_id, v_dest5, '16:00', '20:30', 1, 150000, 'Dạo phố đèn lồng và thả hoa đăng'),
      (v_day3_id, v_dest6, '08:30', '11:00', 0, 500000, 'Mua đặc sản chả bò làm quà');

    RAISE NOTICE 'Đã khởi tạo thành công Lịch trình mới (ID: %)', v_itin_id;
  ELSE
    RAISE NOTICE 'Chưa có user nào trong public.users để gán dữ liệu mẫu.';
  END IF;
END $$;
