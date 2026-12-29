import { Controller, Get } from '@nestjs/common';
import { healthSchema, type Health } from '@clinic/shared';

@Controller('health')
export class HealthController {
  @Get()
  check(): Health {
    return healthSchema.parse({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  }
}
