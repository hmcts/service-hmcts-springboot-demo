const path = require('node:path')
const express = require('express')
const { requireEntra } = require('./entra/require-entra')
const { login } = require('./routes/login')
const { signOut } = require('./routes/sign-out')
const { signUpHook } = require('./routes/sign-up-hook')

function buildApp (config) {
  const app = express()
  app.disable('x-powered-by')
  // Render handles HTTPS and passes requests on over HTTP.
  app.set('trust proxy', 1)
  app.get('/health', (req, res) => res.json({ status: 'UP' }))
  app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'pages', 'home.html')))
  app.get('/login', login(config))
  app.get('/signed-in', (req, res) => res.sendFile(path.join(__dirname, 'pages', 'signed-in.html')))
  app.get('/sign-out', signOut(config))
  // The token is checked before the body is read, so only Entra can make this app parse anything.
  app.post('/entra/attribute-collection-start', requireEntra(config), express.json(), signUpHook(config))
  return app
}

module.exports = { buildApp }
