// Publishing and ordering are free until a payment provider is added.
// Suspension remains the way to switch a business off.
export type Access = { suspended: boolean };
export const allowed = (access?: Access | null) => !access?.suspended;
