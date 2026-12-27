import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  Post,
  Put,
  Query,
  SetMetadata,
} from '@nestjs/common';
import { PUBLISHED_READ } from '../auth/auth.guard.js';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DesignsService } from './designs.service.js';

/** 管理端编辑草稿，桌面与 SuperAgent 只获取当前有效的发布目录。 */
@ApiTags('designs')
@ApiBearerAuth()
@Controller('designs')
export class DesignsController {
  constructor(@Inject(DesignsService) private readonly designs: DesignsService) {}

  @Get() list() {
    return this.designs.list();
  }
  @Get('roles/:id') role(@Param('id') id: string) {
    return this.designs.role(id);
  }
  @Get('catalog')
  @Header('Cache-Control', 'private, no-store')
  @SetMetadata(PUBLISHED_READ, 'designs')
  catalog(@Query('revision') revision?: string) {
    return this.designs.catalog(revision);
  }
  @Post('preview') preview(@Body() body: unknown) {
    return this.designs.preview(body);
  }
  @Get(':id/history') history(@Param('id') id: string) {
    return this.designs.history(id);
  }
  @Put(':id') save(@Param('id') id: string, @Body() body: unknown) {
    return this.designs.save(id, body);
  }
  @Post(':id/publish') publish(@Param('id') id: string, @Body() body: unknown) {
    return this.designs.publish(id, body);
  }
}
