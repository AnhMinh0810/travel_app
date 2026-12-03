import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { JwtStrategy } from './jwt.strategy';

/**
 * AuthModule tự quản lý authentication:
 * - Không dùng Supabase Auth
 * - Dùng bcrypt để băm mật khẩu
 * - Dùng JwtService (@nestjs/jwt) để cấp phát và xác thực JWT
 */
@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),

    // Cấu hình JwtModule với secret từ .env và thời hạn token 7 ngày
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: '7d' as const,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, JwtStrategy],
  exports: [AuthService, JwtAuthGuard, JwtModule],
})
export class AuthModule {}
