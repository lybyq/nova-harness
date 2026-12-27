import { Body, Controller, Post, SetMetadata } from '@nestjs/common';
import { PUBLISHED_READ } from '../auth/auth.guard.js';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ResolveService } from './resolve.service.js';
/** 把角色与 Profile 覆盖解析为精确 Desired State 的 HTTP 入口。 */
@ApiTags('resolve')
@ApiBearerAuth()
@Controller('resolve')
export class ResolveController {
  constructor(private readonly resolver: ResolveService) {}
  @Post()
  @SetMetadata(PUBLISHED_READ, 'resolve')
  resolve(@Body() body: unknown) {
    return this.resolver.resolve(body);
  }
}
