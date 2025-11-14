import {
  AssignRoleDto,
  ConnectEdgeDto,
  CreateRoleDto,
  EvaluateDto,
  GrantPermissionDto,
  ListUserRolesParams,
  RevokeRoleParams,
  RoleIdParams,
  UpdateRoleDto,
} from '../../shared/zod';
import { z } from 'zod';
import { PaginationQuery } from '../../shared/pagination';

export type TCreateRoleDto = z.infer<typeof CreateRoleDto>;
export type TUpdateRoleDto = z.infer<typeof UpdateRoleDto>;
export type TRoleIdParams = z.infer<typeof RoleIdParams>;
export type TConnectEdgeDto = z.infer<typeof ConnectEdgeDto>;
export type TAssignRoleDto = z.infer<typeof AssignRoleDto>;
export type TRevokeRoleParams = z.infer<typeof RevokeRoleParams>;
export type TListUserRolesParams = z.infer<typeof ListUserRolesParams>;
export const ListQuery = PaginationQuery;
export type TListQuery = z.infer<typeof ListQuery>;
export const RevokePermissionDto = GrantPermissionDto; // identical shape
export type TGrantPermissionDto = z.infer<typeof GrantPermissionDto>;
export type TRevokePermissionDto = z.infer<typeof RevokePermissionDto>;
export type TEvaluateDto = z.infer<typeof EvaluateDto>;
