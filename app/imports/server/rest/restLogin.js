import { JsonRoutes } from 'meteor/simple:json-routes';
import authenticateMeteorUserByToken from './middleware/authenticateUserByToken';
import { RateLimiter } from 'meteor/rate-limit';

// RA: Meteor's DDP login rate limit doesn't cover this route, so passwords
// could be tried as fast as a script liked. Limit it per address and per
// account, and give one answer for an unknown account and a wrong password
const loginLimiter = new RateLimiter();
loginLimiter.addRule({ type: 'restLogin', clientAddress: () => true }, 5, 10_000);
loginLimiter.addRule({ type: 'restLogin', account: () => true }, 10, 600_000);

function wrongCredentials() {
  const error = new Meteor.Error('login-failed',
    'Something went wrong. Please check your credentials.');
  error.statusCode = 403;
  return error;
}

// Behind the reverse proxy the last X-Forwarded-For entry is the one it added
function clientAddress(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (forwarded) return String(forwarded).split(',').pop().trim();
  return req.connection?.remoteAddress || req.socket?.remoteAddress || 'unknown';
}

function assertLoginAllowed(req, account) {
  const input = {
    type: 'restLogin',
    clientAddress: clientAddress(req),
    account: String(account).toLowerCase(),
  };
  const result = loginLimiter.check(input);
  loginLimiter.increment(input);
  if (!result.allowed) {
    const error = new Meteor.Error('too-many-requests',
      `Too many login attempts. Try again in ${Math.ceil(result.timeToReset / 1000)} seconds.`);
    error.statusCode = 429;
    throw error;
  }
}
/**
 * Login with username/email and password:
 *   POST /api/login
 *   Body: {"username": "<your username>", "password": "<your password>"}
 *   Alternative Body: {"email": "<your email>", "password": "<your password>"}
 * Successful response:
 *   {
 *     "id": "<your userId>",
 *     "token": "<your user token, save this>",
 *     "tokenExpires": "<date string of token expiry date>"
 *   }
 *
 * Warning: Your token may expire before the given date.
 * Since each user has a limited pool of login tokens. If you get a permission
 * error, you may need to login again to refresh your token
 *
 * Once you have your token, you can use it as a standard bearer token header
 * in other API endpoints:
 *  HTTP.post("/methods/return-five-auth", {
 *    headers: { Authorization: "Bearer <token>" }
 *  }, callback);
**/

JsonRoutes.Middleware.use(JsonRoutes.Middleware.parseBearerToken);
JsonRoutes.Middleware.use(authenticateMeteorUserByToken);

JsonRoutes.add('options', 'api/login', function (req, res) {
  JsonRoutes.sendResult(res);
});

JsonRoutes.add('post', 'api/login', function (req, res) {
  var options = req.body;

  var user;
  if (options?.email) {
    check(options, {
      email: String,
      password: String,
    });
    assertLoginAllowed(req, options.email);
    user = Accounts.findUserByEmail(options.email);
  } else {
    check(options, {
      username: String,
      password: String,
    });
    assertLoginAllowed(req, options.username);
    user = Accounts.findUserByUsername(options.username);
  }

  if (!user) throw wrongCredentials();

  var result = Accounts._checkPassword(user, options.password);
  check(result, {
    userId: String,
    error: Match.Optional(Meteor.Error),
  });

  if (result.error) throw wrongCredentials();

  var stampedLoginToken = Accounts._generateStampedLoginToken();
  check(stampedLoginToken, {
    token: String,
    when: Date,
  });

  Accounts._insertLoginToken(result.userId, stampedLoginToken);

  var tokenExpiration = Accounts._tokenExpiration(stampedLoginToken.when);
  check(tokenExpiration, Date);

  JsonRoutes.sendResult(res, {
    data: {
      id: result.userId,
      token: stampedLoginToken.token,
      tokenExpires: tokenExpiration,
    },
  });

});
