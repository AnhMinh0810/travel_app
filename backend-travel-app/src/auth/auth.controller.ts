import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Request as ExpressRequest } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard, SupabaseUser } from './jwt-auth.guard';

interface AuthenticatedRequest extends ExpressRequest {
  user: SupabaseUser;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * POST /auth/register
   * Đăng ký bằng email/password. Mật khẩu được băm bằng bcrypt.
   */
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  /**
   * POST /auth/login
   * Đăng nhập bằng email/password. Trả về JWT tự cấp phát.
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  /**
   * GET /auth/me
   * Lấy thông tin user đang đăng nhập. Yêu cầu Bearer Token hợp lệ.
   */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMe(@Request() req: AuthenticatedRequest) {
    return this.authService.getMe(req.user.sub);
  }

  /**
   * PATCH /auth/profile
   * Cập nhật thông tin họ tên, ảnh đại diện của user
   */
  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  updateProfile(
    @Request() req: AuthenticatedRequest,
    @Body() body: { fullName?: string; avatarUrl?: string },
  ) {
    return this.authService.updateProfile(req.user.sub, body);
  }
}
