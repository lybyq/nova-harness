import { Controller, Get, Param, Query, SetMetadata } from '@nestjs/common';
import { PUBLISHED_READ } from '../auth/auth.guard.js';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CatalogQueryDto } from './catalog-query.dto.js';
import { CatalogService } from './catalog.service.js';
import { ReadmeService } from './readme.service.js';
import { CatalogLookupDto } from './catalog-lookup.dto.js';

/** 提供统一能力目录、版本、依赖与兼容性只读 API。 */
@ApiTags('catalog')
@ApiBearerAuth()
@Controller()
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly readmes: ReadmeService,
  ) {}

  @Get('catalog')
  list(@Query() query: CatalogQueryDto) {
    return this.catalog.list(query);
  }

  @Get('catalog/search')
  @SetMetadata(PUBLISHED_READ, 'catalog')
  search(@Query() query: CatalogQueryDto) {
    return this.catalog.list(query);
  }

  /** 按可信来源的准确坐标查询能力，多来源重名时要求用户选择，禁止静默匹配。 */
  @Get('catalog/lookup')
  lookup(@Query() query: CatalogLookupDto) {
    return this.catalog.lookup(query);
  }

  @Get('capabilities/:id')
  @SetMetadata(PUBLISHED_READ, 'catalog')
  get(@Param('id') id: string) {
    return this.catalog.get(id);
  }

  @Get('capabilities/:id/versions')
  versions(@Param('id') id: string) {
    return this.catalog.versions(id);
  }

  /** 根据能力 ID 读取已配置来源的 README；浏览器不接触 GitLab/npm 凭据。 */
  @Get('capabilities/:id/readme')
  @SetMetadata(PUBLISHED_READ, 'catalog')
  readme(@Param('id') id: string) {
    return this.readmes.get(id);
  }

  @Get('capabilities/:id/dependencies')
  dependencies(@Param('id') id: string) {
    return this.catalog.dependencies(id);
  }

  @Get('capabilities/:id/compatibility')
  compatibility(@Param('id') id: string) {
    return this.catalog.compatibility(id);
  }
}
