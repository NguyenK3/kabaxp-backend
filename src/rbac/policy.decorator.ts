// src/rbac/policy.decorator.ts
import { SetMetadata } from '@nestjs/common';
import type { AccessLevel, ObjectType } from './policy.catalog';

export const POLICY_META = 'require:policy';
export type RequirePolicyOptions =
  | {
      objectType: ObjectType;
      minLevel: AccessLevel;
      // Lấy objectId từ param (vd: :id, :jobPostId)
      objectIdParam: string;
    }
  | {
      objectType: ObjectType;
      minLevel: AccessLevel;
      // Gán objectId cố định (vd: 0 = global)
      fixedObjectId: number;
    };

export const RequirePermission = (opts: RequirePolicyOptions) =>
  SetMetadata(POLICY_META, opts);
