export const GLOBAL_DISPATCH_ROOM = 'dispatch:global';

export const getOrganizationDispatchRoom = (organizationId: string) => `dispatch:${organizationId}`;
