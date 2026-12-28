import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PermissionGuard } from '../auth/permission.guard';
import { MembersController } from './members.controller';
import { MembersService } from './members.service';

@Module({ imports: [AuthModule], controllers: [MembersController], providers: [MembersService, PermissionGuard] })
export class MembersModule {}
