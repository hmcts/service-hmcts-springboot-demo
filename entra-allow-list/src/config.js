const SANDBOX = {
  issuer: 'https://d44f885c-4fac-47bf-afde-d7d861ec4d7b.ciamlogin.com/d44f885c-4fac-47bf-afde-d7d861ec4d7b/v2.0',
  jwksUri: 'https://hmctsextsbox.ciamlogin.com/d44f885c-4fac-47bf-afde-d7d861ec4d7b/discovery/v2.0/keys',
  loginUrl: 'https://hmctsextsbox.ciamlogin.com/d44f885c-4fac-47bf-afde-d7d861ec4d7b/oauth2/v2.0/authorize',
  loginClientId: '289cc9e3-94df-490b-8536-b0715d5bd6dd',
  signOutUrl: 'https://hmctsextsbox.ciamlogin.com/d44f885c-4fac-47bf-afde-d7d861ec4d7b/oauth2/v2.0/logout'
}

// Microsoft's own app, the same in every tenant, which Entra calls sign-up hooks as.
const ENTRA_CALLER_APP_ID = '99045fe1-7639-4a75-9d4a-577b6ca3810f'

function readConfig (env) {
  if (!env.ENTRA_AUDIENCE) {
    throw new Error('Cannot start: ENTRA_AUDIENCE is not set. ' +
      'It is the client id of the app registration created with the Entra sign-up hook.')
  }
  const domains = (env.ALLOW_LIST_DOMAINS ?? 'scrumconnect.com,hmcts.net,justice.gov.uk')
    .split(',').map(domain => domain.trim().toLowerCase()).filter(Boolean)
  if (domains.length === 0) throw new Error('Cannot start: ALLOW_LIST_DOMAINS is empty.')

  return {
    port: env.PORT || 3200,
    domains,
    audience: env.ENTRA_AUDIENCE,
    issuer: env.ENTRA_ISSUER || SANDBOX.issuer,
    jwksUri: env.ENTRA_JWKS_URI || SANDBOX.jwksUri,
    loginUrl: env.ENTRA_LOGIN_URL || SANDBOX.loginUrl,
    loginClientId: env.ENTRA_LOGIN_CLIENT_ID || SANDBOX.loginClientId,
    signOutUrl: env.ENTRA_SIGN_OUT_URL || SANDBOX.signOutUrl,
    callerAppId: env.ENTRA_CALLER_APP_ID || ENTRA_CALLER_APP_ID
  }
}

module.exports = { readConfig }
