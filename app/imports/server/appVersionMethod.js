import { APP_VERSION } from '/imports/constants/VERSION';

// RA: lets the app show which TAC version the server is running
Meteor.methods({
  getAppVersion() {
    return APP_VERSION;
  },
});
