import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CommunityModule } from '../community/community.module';
import { PermissionGuard } from '../auth/permission.guard';
import { SecurityController } from './security.controller';
import { SecurityService } from './security.service';

@Module({
  imports: [AuthModule, CommunityModule],
  controllers: [SecurityController],
  providers: [SecurityService, PermissionGuard],
})
export class SecurityModule {}
