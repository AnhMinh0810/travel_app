import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { SupabaseService } from '../supabase/supabase.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

/** Cấu trúc user trả về từ bảng public.users */
interface DbUser {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  auth_provider: string;
  password_hash: string | null;
  created_at: string;
}

/** Payload được mã hóa trong JWT */
interface JwtPayload {
  sub: string;
  email: string;
  fullName: string;
}

const BCRYPT_ROUNDS = 10;

@Injectable()
export class AuthService {
  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly jwtService: JwtService,
  ) {}

  // ──────────────────────────────────────────────────────────────
  // HELPER: Tạo JWT access_token từ thông tin user
  // ──────────────────────────────────────────────────────────────
  private signToken(user: DbUser): string {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      fullName: user.full_name,
    };
    return this.jwtService.sign(payload);
  }

  // ──────────────────────────────────────────────────────────────
  // HELPER: Format user trả về client
  // ──────────────────────────────────────────────────────────────
  private formatUser(user: DbUser) {
    return {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      avatarUrl: user.avatar_url,
      authProvider: user.auth_provider,
    };
  }

  // ──────────────────────────────────────────────────────────────
  // 1. ĐĂNG KÝ (Local)
  // ──────────────────────────────────────────────────────────────
  async register(dto: RegisterDto) {
    const supabase = this.supabaseService.getClient();

    // Kiểm tra email đã tồn tại chưa
    const { data: existing } = await supabase
      .from('users')
      .select('id')
      .eq('email', dto.email.toLowerCase())
      .maybeSingle();

    if (existing) {
      throw new ConflictException(
        'Email này đã được đăng ký. Vui lòng dùng email khác hoặc đăng nhập.',
      );
    }

    // Băm mật khẩu
    const password_hash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    // Tạo user mới trong bảng public.users
    const { data: newUser, error } = await supabase
      .from('users')
      .insert({
        email: dto.email.toLowerCase(),
        password_hash,
        full_name: dto.fullName,
        auth_provider: 'local',
      })
      .select('id, email, full_name, avatar_url, auth_provider, password_hash, created_at')
      .single();

    if (error || !newUser) {
      throw new HttpException(
        'Không thể tạo tài khoản. Vui lòng thử lại.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const user = newUser as DbUser;
    const access_token = this.signToken(user);

    return {
      message: 'Đăng ký thành công!',
      access_token,
      user: this.formatUser(user),
    };
  }

  // ──────────────────────────────────────────────────────────────
  // 2. ĐĂNG NHẬP (Local)
  // ──────────────────────────────────────────────────────────────
  async login(dto: LoginDto) {
    const supabase = this.supabaseService.getClient();

    // Tìm user theo email
    const { data: userRow } = await supabase
      .from('users')
      .select('id, email, full_name, avatar_url, auth_provider, password_hash, created_at')
      .eq('email', dto.email.toLowerCase())
      .maybeSingle();

    if (!userRow) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng.');
    }

    const user = userRow as DbUser;

    if (!user.password_hash) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng.');
    }

    // So sánh mật khẩu
    const isMatch = await bcrypt.compare(dto.password, user.password_hash);
    if (!isMatch) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng.');
    }

    const access_token = this.signToken(user);

    return {
      access_token,
      token_type: 'Bearer',
      user: this.formatUser(user),
    };
  }

  // ──────────────────────────────────────────────────────────────
  // 3. LẤY THÔNG TIN USER HIỆN TẠI (cho /auth/me)
  // ──────────────────────────────────────────────────────────────
  async getMe(userId: string) {
    const supabase = this.supabaseService.getClient();

    const { data, error } = await supabase
      .from('users')
      .select('id, email, full_name, avatar_url, auth_provider, password_hash, created_at')
      .eq('id', userId)
      .single();

    if (error || !data) {
      throw new NotFoundException('Không tìm thấy thông tin user.');
    }

    return this.formatUser(data as DbUser);
  }

  // ──────────────────────────────────────────────────────────────
  // 5. CẬP NHẬT THÔNG TIN HỒ SƠ (cho PATCH /auth/profile)
  // ──────────────────────────────────────────────────────────────
  async updateProfile(
    userId: string,
    dto: { fullName?: string; avatarUrl?: string },
  ) {
    const supabase = this.supabaseService.getClient();

    const updatePayload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if (dto.fullName && dto.fullName.trim()) {
      updatePayload.full_name = dto.fullName.trim();
    }
    if (dto.avatarUrl !== undefined) {
      updatePayload.avatar_url = dto.avatarUrl;
    }

    const { data, error } = await supabase
      .from('users')
      .update(updatePayload)
      .eq('id', userId)
      .select(
        'id, email, full_name, avatar_url, auth_provider, password_hash, created_at',
      )
      .single();

    if (error || !data) {
      throw new BadRequestException('Không thể cập nhật hồ sơ người dùng.');
    }

    return this.formatUser(data as DbUser);
  }
}
