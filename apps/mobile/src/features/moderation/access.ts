export function isActiveAdmin(user: object | undefined) {
  return !!user && 'role' in user && user.role === 'admin' && 'status' in user && user.status === 'active';
}
