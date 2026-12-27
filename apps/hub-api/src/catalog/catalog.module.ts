import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';
import { ReadmeService } from './readme.service.js';

/** 注册并导出 Catalog 查询服务，供其他 Hub 模块复用。 */
@Module({
  controllers: [CatalogController],
  providers: [CatalogService, ReadmeService],
  exports: [CatalogService],
})
export class CatalogModule {}
