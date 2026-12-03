-- ============================================================
-- SEED DATA: Chuyến đi Đà Lạt 3N2Đ
-- Chạy script này trên Supabase SQL Editor
-- LƯU Ý: Thay <YOUR_USER_ID> bằng UUID của user thật trong
-- bảng auth.users (lấy từ Supabase Dashboard → Authentication)
-- ============================================================

-- ── BƯỚC 0: Khai báo user_id dùng cho toàn script ─────────
DO $$
DECLARE
  v_user_id UUID := '8882d051-5a33-4f97-bdaa-5b385ee3eac1';  -- ← THAY UUID CỦA BẠN VÀO ĐÂY

  v_trip_id UUID;
  v_day1_id UUID;
  v_day2_id UUID;
  v_day3_id UUID;

  v_loc_pho    UUID;
  v_loc_cafe   UUID;
  v_loc_dinh   UUID;
  v_loc_xuanhuong UUID;
  v_loc_datanla UUID;

  v_journal_id UUID;

BEGIN

-- ============================================================
-- BƯỚC 1: TẠO BẢNG (nếu chưa có) - chạy lần đầu tiên
-- ============================================================

CREATE TABLE IF NOT EXISTS trips (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  destination      TEXT NOT NULL,
  start_date       DATE NOT NULL,
  end_date         DATE NOT NULL,
  estimated_budget NUMERIC(12, 0) DEFAULT 0,
  status           TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMPLETED', 'CANCELLED')),
  cover_image_url  TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trip_days (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id    UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day_number INT NOT NULL,
  date       DATE NOT NULL,
  title      TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS locations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  address     TEXT,
  latitude    DOUBLE PRECISION NOT NULL,
  longitude   DOUBLE PRECISION NOT NULL,
  category    TEXT DEFAULT 'ATTRACTION',
  description TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trip_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_day_id    UUID NOT NULL REFERENCES trip_days(id) ON DELETE CASCADE,
  location_id    UUID REFERENCES locations(id),
  title          TEXT NOT NULL,
  scheduled_time TIME,
  duration_mins  INT DEFAULT 60,
  notes          TEXT,
  is_completed   BOOLEAN DEFAULT FALSE,
  checked_in_at  TIMESTAMPTZ,
  order_index    INT DEFAULT 0,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS journals (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_item_id UUID NOT NULL REFERENCES trip_items(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content      TEXT NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS journal_media (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id UUID NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  url        TEXT NOT NULL,
  media_type TEXT DEFAULT 'IMAGE',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expenses (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id      UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trip_item_id UUID REFERENCES trip_items(id),
  title        TEXT NOT NULL,
  amount       NUMERIC(12, 0) NOT NULL,
  category     TEXT NOT NULL CHECK (category IN ('FOOD','TRANSPORT','TICKET','ACCOMMODATION','OTHER')),
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- BƯỚC 2: NHẬP DỮ LIỆU MẪU
-- ============================================================

-- ── Trip ──────────────────────────────────────────────────
INSERT INTO trips (id, user_id, title, destination, start_date, end_date, estimated_budget, status)
VALUES (
  gen_random_uuid(),
  v_user_id,
  'Chuyến đi Đà Lạt 3N2Đ',
  'Đà Lạt, Lâm Đồng',
  CURRENT_DATE,
  CURRENT_DATE + INTERVAL '2 days',
  5000000,
  'ACTIVE'
)
RETURNING id INTO v_trip_id;

-- ── Trip Days ─────────────────────────────────────────────
INSERT INTO trip_days (id, trip_id, day_number, date, title) VALUES
  (gen_random_uuid(), v_trip_id, 1, CURRENT_DATE,                   'Ngày 1 — Khám phá Trung Tâm'),
  (gen_random_uuid(), v_trip_id, 2, CURRENT_DATE + INTERVAL '1 day', 'Ngày 2 — Thiên Nhiên & Thác Nước'),
  (gen_random_uuid(), v_trip_id, 3, CURRENT_DATE + INTERVAL '2 days','Ngày 3 — Vườn Hoa & Mua Sắm');

-- Lấy ID các ngày
SELECT id INTO v_day1_id FROM trip_days WHERE trip_id = v_trip_id AND day_number = 1;
SELECT id INTO v_day2_id FROM trip_days WHERE trip_id = v_trip_id AND day_number = 2;
SELECT id INTO v_day3_id FROM trip_days WHERE trip_id = v_trip_id AND day_number = 3;

-- ── Locations (tọa độ GPS thực tế tại Đà Lạt) ─────────────
INSERT INTO locations (id, name, address, latitude, longitude, category, description) VALUES
  (gen_random_uuid(), 'Quán Phở Bắc Hương', '8 Khu Hòa Bình, Đà Lạt', 11.9404, 108.4380, 'FOOD',        'Phở bắc nổi tiếng, mở cửa từ 6h sáng'),
  (gen_random_uuid(), 'Cà Phê The Married Beans', '36A/3 Thánh Mẫu, Đà Lạt', 11.9422, 108.4363, 'CAFE', 'Cà phê view đẹp nhìn ra thung lũng'),
  (gen_random_uuid(), 'Dinh Bảo Đại', '1 Triệu Việt Vương, Đà Lạt', 11.9302, 108.4401, 'ATTRACTION',   'Dinh thự của vua Bảo Đại, kiến trúc Pháp đẹp'),
  (gen_random_uuid(), 'Hồ Xuân Hương', 'Trần Quốc Toản, Đà Lạt', 11.9415, 108.4454, 'ATTRACTION',      'Hồ trung tâm thành phố, lý tưởng buổi chiều'),
  (gen_random_uuid(), 'Thác Datanla', 'Quốc lộ 20, Đà Lạt', 11.8981, 108.4456, 'ATTRACTION',           'Thác nước đẹp cách trung tâm 7km');

-- Lấy ID các địa điểm
SELECT id INTO v_loc_pho      FROM locations WHERE name = 'Quán Phở Bắc Hương';
SELECT id INTO v_loc_cafe     FROM locations WHERE name = 'Cà Phê The Married Beans';
SELECT id INTO v_loc_dinh     FROM locations WHERE name = 'Dinh Bảo Đại';
SELECT id INTO v_loc_xuanhuong FROM locations WHERE name = 'Hồ Xuân Hương';
SELECT id INTO v_loc_datanla  FROM locations WHERE name = 'Thác Datanla';

-- ── Trip Items - Ngày 1 ────────────────────────────────────
INSERT INTO trip_items (trip_day_id, location_id, title, scheduled_time, duration_mins, notes, order_index) VALUES
  (v_day1_id, v_loc_pho,        'Ăn sáng Phở Bắc Hương',          '08:00:00', 45,  'Phở bắc ngon, đến sớm tránh đông', 1),
  (v_day1_id, v_loc_cafe,       'Cà phê sáng The Married Beans',   '09:30:00', 60,  'Order Cà phê trứng đặc biệt',       2),
  (v_day1_id, v_loc_dinh,       'Tham quan Dinh Bảo Đại',          '11:00:00', 90,  'Mua vé 40.000đ/người',              3),
  (v_day1_id, NULL,             'Ăn trưa & Nghỉ ngơi',             '12:30:00', 90,  'Chợ Đà Lạt tầng 2',                4),
  (v_day1_id, v_loc_xuanhuong,  'Dạo quanh Hồ Xuân Hương',         '15:00:00', 120, 'Thuê xe đạp 50.000đ/giờ',          5);

-- ── Trip Items - Ngày 2 ────────────────────────────────────
INSERT INTO trip_items (trip_day_id, location_id, title, scheduled_time, duration_mins, notes, order_index) VALUES
  (v_day2_id, NULL,             'Ăn sáng tại khách sạn',           '08:00:00', 30,  NULL,                                1),
  (v_day2_id, v_loc_datanla,    'Khám phá Thác Datanla',           '09:30:00', 180, 'Trải nghiệm tàu lượn 130.000đ',    2),
  (v_day2_id, NULL,             'Ăn trưa Bánh Mì Bơ Đà Lạt',      '13:00:00', 45,  'Bánh mì nổi tiếng nhất ĐL',        3),
  (v_day2_id, NULL,             'Vườn Hoa Đà Lạt',                 '15:00:00', 120, 'Vé vào cổng 50.000đ',              4);

-- ── Trip Items - Ngày 3 ────────────────────────────────────
INSERT INTO trip_items (trip_day_id, location_id, title, scheduled_time, duration_mins, notes, order_index) VALUES
  (v_day3_id, NULL,             'Ăn sáng & Check-out khách sạn',   '08:00:00', 60,  NULL,                                1),
  (v_day3_id, NULL,             'Mua đặc sản: Mứt Dâu, Atiso',    '09:30:00', 90,  'Chợ Đà Lạt tầng 1',               2),
  (v_day3_id, NULL,             'Cơm trưa & Ra sân bay',           '12:00:00', 120, 'Sân bay Liên Khương cách 30km',    3);

-- ── Expenses mẫu (đã phát sinh) ───────────────────────────
INSERT INTO expenses (trip_id, user_id, title, amount, category) VALUES
  (v_trip_id, v_user_id, 'Vé máy bay khứ hồi', 1800000, 'TRANSPORT'),
  (v_trip_id, v_user_id, 'Khách sạn 2 đêm',    800000,  'ACCOMMODATION'),
  (v_trip_id, v_user_id, 'Phở sáng Ngày 1',    65000,   'FOOD');

-- ── Kết quả ───────────────────────────────────────────────
RAISE NOTICE 'Seed data hoàn thành!';
RAISE NOTICE 'Trip ID: %', v_trip_id;
RAISE NOTICE 'Day 1 ID: %', v_day1_id;
RAISE NOTICE 'Hãy lưu lại Trip ID để test API.';

END $$;

-- ============================================================
-- KIỂM TRA DỮ LIỆU ĐÃ NHẬP
-- ============================================================
-- Chạy query này để xác nhận:
/*
SELECT
  t.title as trip_title,
  t.status,
  t.estimated_budget,
  td.day_number,
  td.date,
  ti.scheduled_time,
  ti.title as item_title,
  l.name as location_name,
  l.latitude,
  l.longitude
FROM trips t
JOIN trip_days td ON td.trip_id = t.id
JOIN trip_items ti ON ti.trip_day_id = td.id
LEFT JOIN locations l ON l.id = ti.location_id
ORDER BY td.day_number, ti.order_index;
*/
