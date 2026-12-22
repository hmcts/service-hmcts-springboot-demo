const { createRemoteJWKSet, jwtVerify, errors } = require('jose')

/** Lets a request through only when its bearer token was issued to Entra's own sign-up caller. */
function requireEntra (config) {
  const keys = createRemoteJWKSet(new URL(config.jwksUri))

  return async (req, res, next) => {
    const [, token] = /^Bearer (.+)$/i.exec(req.get('Authorization') ?? '') ?? []
    if (!token) return refuse(res, 'no bearer token')

    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer: config.issuer,
        audience: config.audience,
        algorithms: ['RS256'],
        requiredClaims: ['exp']
      })
      if (payload.azp !== config.callerAppId) return refuse(res, `unexpected azp ${payload.azp}`)
    } catch (err) {
      return refuse(res, describe(err))
    }
    next()
  }
}

function refuse (res, reason) {
  console.warn('Call refused: %s', reason)
  res.status(401).set('WWW-Authenticate', 'Bearer').end()
}

/** jose checks the signature first, so a claim named here really was issued by the tenant. */
function describe (err) {
  return err instanceof errors.JWTClaimValidationFailed
    ? `unexpected ${err.claim} ${err.payload[err.claim]}`
    : err.code ?? err.message
}

module.exports = { requireEntra }
