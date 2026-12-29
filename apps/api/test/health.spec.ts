import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { healthSchema } from '@clinic/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('GET /health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 200 and matches the shared schema', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(healthSchema.parse(res.body).status).toBe('ok');
  });
});
