import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

/** 精确来源定位，不使用模糊搜索或第一页结果推断安装对象。 */
export class CatalogLookupDto {
  @IsString() @MaxLength(2048) locator!: string;
  @IsIn(['gitlab', 'npm']) kind!: 'gitlab' | 'npm';
  @IsOptional() @IsString() @MaxLength(128) sourceId?: string;
  @IsOptional() @IsString() @MaxLength(512) skill?: string;
}
