import updatePatreonDetails from '/imports/api/users/patreon/updatePatreonDetails';
const ONE_DAY = 24 * 60 * 60 * 1000;

Accounts.onLogin(({ user }) => {
  let patreon = user.services && user.services.patreon;
  if (patreon) {
    const timeSinceIdentityUpdate = new Date() - patreon.lastUpdatedIdentity;
    if (timeSinceIdentityUpdate > ONE_DAY) {
      // RA: async now. Don't hold up the login; a failed refresh used to throw
      // into the login hook, now it is logged instead
      updatePatreonDetails(user).catch(error => {
        console.warn('Patreon details update failed on login', error);
      });
    }
  }
});
