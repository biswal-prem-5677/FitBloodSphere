import { createPermissions } from '@/services/permissions';

export const PROFILES = {
  Member_c: {
    label: 'Member',
    isDefault: true,
    isPublic: false,
    canManageTeam: true,
    accessMode: 'Both',
    reportsTo: null,
  },
};

const TABLE_PERMISSIONS = {
  Member_c: {
    workouts_c: { access: 'Full' },
    nutrition_logs_c: { access: 'Full' },
    progress_entries_c: { access: 'Full' },
  },
};

export const { getProfileMeta, getTableAccess, getFieldAccess } = createPermissions(PROFILES, TABLE_PERMISSIONS);
