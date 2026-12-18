import { Controller, Post, Query, UploadedFile, UseGuards, UseInterceptors, ParseEnumPipe } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UploadsService } from './uploads.service';

@ApiTags('admin: uploads')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/uploads')
export class UploadsController {
  constructor(private readonly svc: UploadsService) {}

  @Post('image')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  upload(
    @UploadedFile() file: { buffer: Buffer; mimetype: string; size: number } | undefined,
    @Query('folder', new ParseEnumPipe(['products', 'categories', 'settings'] as const)) folder: 'products' | 'categories' | 'settings',
  ) {
    return this.svc.uploadImage(file, folder);
  }
}
