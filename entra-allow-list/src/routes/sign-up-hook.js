const { isAllowed } = require('../allow-list')

// Microsoft's example for this hook says email. Entra's user records say emailAddress.
const EMAIL_TYPES = ['email', 'emailAddress']

const CONTINUE = { '@odata.type': 'microsoft.graph.attributeCollectionStart.continueWithDefaultBehavior' }
const BLOCK = {
  '@odata.type': 'microsoft.graph.attributeCollectionStart.showBlockPage',
  title: 'Registration is not available',
  message: 'You need an email address from an approved organisation to register.'
}

function signUpHook (config) {
  return (req, res) => {
    const email = emailFrom(req.body)
    const allowed = isAllowed(email, config.domains)
    console.log('Sign-up %s: %s', allowed ? 'allowed' : 'blocked', describe(email, req.body))
    res.json({
      data: {
        '@odata.type': 'microsoft.graph.onAttributeCollectionStartResponseData',
        actions: [allowed ? CONTINUE : BLOCK]
      }
    })
  }
}

function emailFrom (event) {
  return identitiesIn(event).find(identity => EMAIL_TYPES.includes(identity?.signInType))?.issuerAssignedId
}

/** The domain, or what Entra sent instead of an email. Never the address itself. */
function describe (email, event) {
  if (typeof email === 'string') return `domain ${JSON.stringify(email.slice(email.lastIndexOf('@') + 1))}`
  const types = identitiesIn(event).map(identity => identity?.signInType)
  const attributes = Object.keys(event?.data?.userSignUpInfo?.attributes ?? {})
  return `no email found, identity types ${JSON.stringify(types)}, attributes ${JSON.stringify(attributes)}`
}

function identitiesIn (event) {
  const identities = event?.data?.userSignUpInfo?.identities
  return Array.isArray(identities) ? identities : []
}

module.exports = { signUpHook }
