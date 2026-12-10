export function userToDto(user) {
  return {
    id: user._id,
    email: user.email,
    name: user.name,
    picture: user.picture,
    authProvider: user.authProvider,
  };
}