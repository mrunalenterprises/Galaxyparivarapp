import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PermissionGuard } from '../auth/permission.guard';
import { SocietyController } from './society.controller';
import { SocietyService } from './society.service';

@Module({
  imports: [AuthModule],
  controllers: [SocietyController],
  providers: [SocietyService, PermissionGuard],
})
export class SocietyModule {}
