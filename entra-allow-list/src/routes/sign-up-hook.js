const { isAllowed } = require('../allow-list')

const CONTINUE = { '@odata.type': 'microsoft.graph.attributeCollectionStart.continueWithDefaultBehavior' }
const BLOCK = {
  '@odata.type': 'microsoft.graph.attributeCollectionStart.showBlockPage',
  title: 'Registration is not available',
  message: 'You need an email address from an approved organisation to register.'
}

function signUpHook (config) {
  return (req, res) => {
    const allowed = isAllowed(emailFrom(req.body), config.domains)
    console.log('Sign-up %s', allowed ? 'allowed' : 'blocked')
    res.json({
      data: {
        '@odata.type': 'microsoft.graph.onAttributeCollectionStartResponseData',
        actions: [allowed ? CONTINUE : BLOCK]
      }
    })
  }
}

function emailFrom (event) {
  const identities = event?.data?.userSignUpInfo?.identities
  if (!Array.isArray(identities)) return undefined
  return identities.find(identity => identity?.signInType?.toLowerCase?.() === 'email')?.issuerAssignedId
}

module.exports = { signUpHook }
