import emailTemplate from './emailTemplate';

// RA: send from this deployment's own domain, not dicecloud.com
Accounts.emailTemplates.from = process.env.MAIL_FROM
  || `no-reply@${new URL(Meteor.absoluteUrl()).hostname}`;
Accounts.emailTemplates.siteName = 'The Abyssal Codex';

Accounts.emailTemplates.enrollAccount = {
  subject: () => 'The Abyssal Codex Invite',
  html: (user, url) => emailTemplate({
    heading: 'The Abyssal Codex Invite',
    text: 'You have been invited to The Abyssal Codex, click the button below to begin.',
    buttonText: 'Get Started',
    url: url.replace('#/', ''),
  }),
};

Accounts.emailTemplates.resetPassword = {
  subject: () => 'The Abyssal Codex Password Reset',
  html: (user, url) => emailTemplate({
    heading: 'Password Reset',
    text: 'If you did not request this password reset, please ignore this email.',
    buttonText: 'Reset Password',
    url: url.replace('#/', ''),
  }),
};

Accounts.emailTemplates.verifyEmail = {
  subject: () => 'The Abyssal Codex Email Verification',
  html: (user, url) => emailTemplate({
    heading: 'The Abyssal Codex Email Verification',
    text: 'Click below to verify your email address',
    buttonText: 'Verify Email',
    url: url.replace('#/', ''),
  }),
};
