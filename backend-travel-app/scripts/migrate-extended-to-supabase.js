/**
 * Script chuyển dữ liệu 1 lần từ data/trips-extended.json lên Supabase PostgreSQL.
 * Cách chạy (SAU KHI đã chạy scripts/init-extended-schema.sql trên Supabase SQL Editor):
 *   cd backend-travel-app
 *   node scripts/migrate-extended-to-supabase.js
 */
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main() {
  loadEnv(path.resolve(__dirname, '../.env'));

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_KEY;
  if (!supabaseUrl || !supabaseKey) {
    console.error('❌ Thiếu SUPABASE_URL hoặc SUPABASE_KEY trong file .env');
    process.exit(1);
  }

  const jsonPath = path.resolve(__dirname, '../data/trips-extended.json');
  if (!fs.existsSync(jsonPath)) {
    console.log('ℹ️ Không tìm thấy data/trips-extended.json — không cần migrate dữ liệu cũ.');
    return;
  }

  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  console.log('🚀 Bắt đầu chuyển dữ liệu từ trips-extended.json lên Supabase...');

  // 1. Cập nhật budgets & tripMeta lên bảng trips
  const tripIds = new Set([
    ...Object.keys(data.budgets || {}),
    ...Object.keys(data.tripMeta || {}),
  ]);
  for (const tripId of tripIds) {
    const meta = data.tripMeta?.[tripId];
    const patch = {};
    if (data.budgets?.[tripId] !== undefined) patch.estimated_budget = Number(data.budgets[tripId]);
    if (meta?.privacy) patch.privacy = meta.privacy;
    if (meta?.travel_style) patch.travel_style = meta.travel_style;
    if (meta?.author_name) patch.author_name = meta.author_name;
    if (meta?.author_email) patch.author_email = meta.author_email;
    if (meta?.clone_count !== undefined) patch.clone_count = Number(meta.clone_count);

    if (Object.keys(patch).length > 0) {
      const { error } = await supabase.from('trips').update(patch).eq('id', tripId);
      if (error) console.warn(`  ⚠️ trips(${tripId}):`, error.message);
    }
  }

  // 2. Cập nhật checkIns, verifiedCheckIns, categories, costs, pinnedActivities lên trip_activities
  const actIds = new Set([
    ...Object.keys(data.checkIns || {}),
    ...Object.keys(data.verifiedCheckIns || {}),
    ...Object.keys(data.categories || {}),
    ...Object.keys(data.costs || {}),
    ...Object.keys(data.pinnedActivities || {}),
  ]);
  for (const actId of actIds) {
    const patch = {};
    if (data.checkIns?.[actId]) patch.checked_in_at = data.checkIns[actId];
    if (data.verifiedCheckIns?.[actId] !== undefined) {
      patch.is_verified_checkin = !!data.verifiedCheckIns[actId];
    }
    if (data.categories?.[actId]) patch.category = data.categories[actId];
    if (data.costs?.[actId] !== undefined) patch.cost = Number(data.costs[actId]);
    if (data.pinnedActivities?.[actId] !== undefined) {
      patch.is_pinned = !!data.pinnedActivities[actId];
    }

    if (Object.keys(patch).length > 0) {
      const { error } = await supabase.from('trip_activities').update(patch).eq('id', actId);
      if (error) console.warn(`  ⚠️ trip_activities(${actId}):`, error.message);
    }
  }

  // 3. Chuyển trip_members
  for (const m of data.members || []) {
    const { error } = await supabase
      .from('trip_members')
      .upsert(
        {
          trip_id: m.trip_id,
          email: m.email.toLowerCase().trim(),
          role: m.role || 'EDITOR',
          status: m.status || 'ACCEPTED',
          created_at: m.created_at || new Date().toISOString(),
        },
        { onConflict: 'trip_id,email' },
      );
    if (error) console.warn(`  ⚠️ trip_members(${m.email}):`, error.message);
  }

  // 4. Chuyển trip_expenses (tránh trùng lặp theo trip_id + title + amount)
  for (const e of data.expenses || []) {
    const { data: existing } = await supabase
      .from('trip_expenses')
      .select('id')
      .eq('trip_id', e.trip_id)
      .eq('title', e.title)
      .eq('amount', Number(e.amount))
      .maybeSingle();

    if (!existing) {
      const { error } = await supabase.from('trip_expenses').insert({
        trip_id: e.trip_id,
        activity_id: e.activity_id || null,
        title: e.title,
        amount: Number(e.amount),
        category: e.category || 'OTHER',
        paid_by: e.paid_by || 'Tôi',
        created_at: e.created_at || new Date().toISOString(),
      });
      if (error) console.warn(`  ⚠️ trip_expenses(${e.title}):`, error.message);
    }
  }

  // 5. Chuyển trip_journals
  for (const j of data.journals || []) {
    const { error } = await supabase.from('trip_journals').insert({
      activity_id: j.activity_id,
      content: j.content || '',
      media_urls: j.media_urls || [],
      created_at: j.created_at || new Date().toISOString(),
    });
    if (error) console.warn(`  ⚠️ trip_journals(${j.activity_id}):`, error.message);
  }

  // 6. Chuyển trip_likes
  for (const [tripId, userIds] of Object.entries(data.tripLikes || {})) {
    for (const userId of userIds || []) {
      const { error } = await supabase
        .from('trip_likes')
        .upsert({ trip_id: tripId, user_id: userId }, { onConflict: 'trip_id,user_id' });
      if (error) console.warn(`  ⚠️ trip_likes(${tripId}):`, error.message);
    }
  }

  // 7. Chuyển trip_bookmarks
  for (const b of data.bookmarks || []) {
    const { error } = await supabase.from('trip_bookmarks').upsert(
      {
        user_id: b.user_id,
        trip_id: b.trip_id,
        collection_name: b.collection_name || 'Lịch trình yêu thích',
        created_at: b.created_at || new Date().toISOString(),
      },
      { onConflict: 'user_id,trip_id' },
    );
    if (error) console.warn(`  ⚠️ trip_bookmarks(${b.trip_id}):`, error.message);
  }

  // 8. Chuyển userProfiles (bio, cover_url, phone) lên users
  for (const [userId, profile] of Object.entries(data.userProfiles || {})) {
    const { error } = await supabase
      .from('users')
      .update({
        bio: profile.bio || '',
        cover_url: profile.cover_url || '',
        phone: profile.phone || '',
      })
      .eq('id', userId);
    if (error) console.warn(`  ⚠️ users(${userId}):`, error.message);
  }

  console.log('✅ Hoàn tất chuyển dữ liệu lên Supabase! Bạn có thể xóa thư mục data/trips-extended.json.');
}

main().catch((err) => {
  console.error('❌ Lỗi khi migrate:', err);
  process.exit(1);
});
