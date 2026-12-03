-- ============================================================
-- SCRIPT SQL: KHỞI TẠO CSDL QUẢN LÝ LỊCH TRÌNH CÁ NHÂN (TRIPS CORE)
-- Copy toàn bộ nội dung script này và chạy trên Supabase SQL Editor
-- ============================================================

-- 1. Xóa các bảng cũ nếu cần làm mới (theo thứ tự khóa ngoại)
DROP TABLE IF EXISTS public.trip_activities CASCADE;
DROP TABLE IF EXISTS public.trip_days CASCADE;
DROP TABLE IF EXISTS public.trips CASCADE;
DROP TABLE IF EXISTS public.destinations CASCADE;

-- 2. Bảng trips (Thông tin chuyến đi cá nhân)
CREATE TABLE public.trips (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title       VARCHAR(255) NOT NULL,
  description TEXT,
  start_date  DATE NOT NULL,
  end_date    DATE NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT check_trip_dates CHECK (end_date >= start_date)
);

-- 3. Bảng trip_days (Các ngày chi tiết trong chuyến đi)
CREATE TABLE public.trip_days (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id    UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  day_number INT NOT NULL,
  date       DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_trip_day_number UNIQUE (trip_id, day_number)
);

-- 4. Bảng destinations (Danh mục địa điểm du lịch & điểm tùy chỉnh)
CREATE TABLE public.destinations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       VARCHAR(255) NOT NULL,
  address    TEXT,
  latitude   DECIMAL(10, 7) NOT NULL DEFAULT 0,
  longitude  DECIMAL(10, 7) NOT NULL DEFAULT 0,
  is_custom  BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Bảng trip_activities (Từng mốc hoạt động / địa điểm trong ngày)
CREATE TABLE public.trip_activities (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_day_id    UUID NOT NULL REFERENCES public.trip_days(id) ON DELETE CASCADE,
  destination_id UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
  start_time     TIME NULL,
  order_index    INT NOT NULL DEFAULT 0,
  note           TEXT,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Tối ưu hóa truy vấn bằng các Indexes
CREATE INDEX idx_trips_user_id ON public.trips(user_id);
CREATE INDEX idx_trip_days_trip_id ON public.trip_days(trip_id);
CREATE INDEX idx_trip_activities_trip_day_id ON public.trip_activities(trip_day_id);
CREATE INDEX idx_trip_activities_destination_id ON public.trip_activities(destination_id);

-- 7. Phân quyền truy cập (Permissions & RLS)
ALTER TABLE public.trips DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_days DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.destinations DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_activities DISABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE public.trips TO postgres, anon, authenticated, service_role;
GRANT ALL ON TABLE public.trip_days TO postgres, anon, authenticated, service_role;
GRANT ALL ON TABLE public.destinations TO postgres, anon, authenticated, service_role;
GRANT ALL ON TABLE public.trip_activities TO postgres, anon, authenticated, service_role;

-- 8. Trigger tự động cập nhật updated_at
CREATE OR REPLACE FUNCTION public.set_trips_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_trips_updated_at ON public.trips;
CREATE TRIGGER trg_trips_updated_at
  BEFORE UPDATE ON public.trips
  FOR EACH ROW EXECUTE FUNCTION public.set_trips_updated_at();

DROP TRIGGER IF EXISTS trg_trip_activities_updated_at ON public.trip_activities;
CREATE TRIGGER trg_trip_activities_updated_at
  BEFORE UPDATE ON public.trip_activities
  FOR EACH ROW EXECUTE FUNCTION public.set_trips_updated_at();

-- 9. Chèn dữ liệu mẫu các địa điểm du lịch nổi tiếng để phục vụ tìm kiếm ở Bước 4
INSERT INTO public.destinations (name, address, latitude, longitude, is_custom) VALUES
  ('Hồ Xuân Hương', 'Phường 1, TP. Đà Lạt, Lâm Đồng', 11.9404190, 108.4373470, false),
  ('Quảng trường Lâm Viên', 'Trần Quốc Toản, Phường 1, TP. Đà Lạt', 11.9360870, 108.4452140, false),
  ('Vườn hoa Thành phố Đà Lạt', 'Đường Bà Huyện Thanh Quan, Phường 8, Đà Lạt', 11.9507110, 108.4516330, false),
  ('Đỉnh Langbiang', 'Thị trấn Lạc Dương, Huyện Lạc Dương, Lâm Đồng', 12.0463890, 108.4352780, false),
  ('Chợ đêm Đà Lạt', 'Nguyễn Thị Minh Khai, Phường 1, TP. Đà Lạt', 11.9423850, 108.4363290, false),
  ('Chùa Linh Phước (Chùa Ve Chai)', '120 Tự Phước, Trại Mát, TP. Đà Lạt', 11.9442000, 108.4984000, false),
  ('Thác Datanla', 'Quốc lộ 20 Đèo Prenn, Phường 3, TP. Đà Lạt', 11.9030000, 108.4500000, false),
  ('Cầu Vàng (Bà Nà Hills)', 'Thôn An Sơn, Hòa Vang, Đà Nẵng', 15.9950000, 107.9960000, false),
  ('Bán đảo Sơn Trà', 'Thọ Quang, Sơn Trà, Đà Nẵng', 16.1150000, 108.2750000, false),
  ('Phố cổ Hội An', 'Minh An, TP. Hội An, Quảng Nam', 15.8800580, 108.3262330, false);

-- 10. Làm mới schema cache của PostgREST
NOTIFY pgrst, 'reload schema';
