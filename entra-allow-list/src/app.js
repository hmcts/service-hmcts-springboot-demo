const path = require('node:path')
const express = require('express')
const { requireEntra } = require('./entra/require-entra')
const { signUpHook } = require('./routes/sign-up-hook')

function buildApp (config) {
  const app = express()
  app.disable('x-powered-by')
  app.get('/health', (req, res) => res.json({ status: 'UP' }))
  app.get('/signed-in', (req, res) => res.sendFile(path.join(__dirname, 'pages', 'signed-in.html')))
  // The token is checked before the body is read, so only Entra can make this app parse anything.
  app.post('/entra/attribute-collection-start', requireEntra(config), express.json(), signUpHook(config))
  return app
}

module.exports = { buildApp }
