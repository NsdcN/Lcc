import { Controller, Get, Param, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { parseIntParam, parseStrParam } from '../../common/query';

@Controller('cells')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  async list(
    @Query('q') q?: string,
    @Query('formFactor') formFactor?: string,
    @Query('sort') sort?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ): Promise<{ data: unknown[]; page: unknown; meta: unknown }> {
    const startedAt = Date.now();
    const result = await this.catalog.list({
      q: parseStrParam(q),
      formFactor: parseStrParam(formFactor),
      sort: parseStrParam(sort),
      limit: parseIntParam(limit, 20, 1, 100),
      offset: parseIntParam(offset, 0, 0, 1_000_000),
    });
    return { ...result, meta: { tookMs: Date.now() - startedAt } };
  }

  @Get(':slug')
  async detail(@Param('slug') slug: string): Promise<{ data: unknown; meta: unknown }> {
    const startedAt = Date.now();
    const data = await this.catalog.detail(slug);
    return { data, meta: { tookMs: Date.now() - startedAt } };
  }
}
