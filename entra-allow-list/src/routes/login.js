const { randomUUID } = require('node:crypto')

/** Sends people to Entra to log in or sign up. Entra sends them back to /signed-in with an ID token. */
function login (config) {
  return (req, res) => {
    const url = new URL(config.loginUrl)
    url.search = new URLSearchParams({
      client_id: config.loginClientId,
      redirect_uri: `${req.protocol}://${req.get('host')}/signed-in`,
      response_type: 'id_token',
      scope: 'openid profile email',
      nonce: randomUUID(),
      prompt: 'login'
    })
    res.redirect(url.toString())
  }
}

module.exports = { login }
