// src/rbac/policy.guard.ts
import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { POLICY_META, type RequirePolicyOptions } from './policy.decorator';
import { RolesService } from '../roles/roles.service';
import type { AccessLevel } from './policy.catalog';
import { levelRank } from './policy.catalog';

const isAccessLevel = (v: unknown): v is AccessLevel =>
  v === 'READ' || v === 'WRITE' || v === 'DELETE';

@Injectable()
export class PolicyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly roles: RolesService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const opts = this.reflector.get<RequirePolicyOptions>(
      POLICY_META,
      ctx.getHandler(),
    );
    if (!opts) return true;

    const req = ctx
      .switchToHttp()
      .getRequest<Request & { user?: { id: number; email?: string } }>();
    const userId = req.user?.id;
    if (!userId) throw new ForbiddenException('Unauthenticated');

    const objectId = this.resolveObjectId(req, opts);

    const { level } = await this.roles.evaluate(
      userId,
      opts.objectType,
      objectId,
    );

    // Chuẩn hoá để KHÔNG truyền any/'NONE' vào levelRank
    const userLevel: AccessLevel | null = isAccessLevel(level) ? level : null;

    const ok = levelRank(userLevel) >= levelRank(opts.minLevel);
    if (!ok) {
      throw new ForbiddenException(
        `Insufficient permission: need ${opts.minLevel} on ${opts.objectType}#${objectId} (got ${level ?? 'NONE'})`,
      );
    }
    return true;
  }

  private resolveObjectId(req: Request, opts: RequirePolicyOptions): number {
    if ('objectIdParam' in opts) {
      const paramName = opts.objectIdParam;
      // KHÔNG dùng any: cast sang Record<string, unknown> rồi kiểm tra kiểu
      const params = req.params as Record<string, unknown>;
      const raw = params[paramName];

      if (typeof raw !== 'string' || raw.trim() === '') {
        throw new BadRequestException(
          `Invalid object id in param '${paramName}'`,
        );
      }
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) {
        throw new BadRequestException(
          `Invalid object id in param '${paramName}'`,
        );
      }
      return n;
    }
    return opts.fixedObjectId;
  }
}
