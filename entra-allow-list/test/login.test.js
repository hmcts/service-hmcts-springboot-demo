const { test } = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const { buildApp } = require('../src/app')
const { readConfig } = require('../src/config')

test('home_page_should_have_a_login_button', async () => {
  const response = await request(appWith({})).get('/').expect(200)

  assert.match(response.text, /href="\/login"/)
})

test('login_should_redirect_to_entra_and_come_back_to_the_signed_in_page', async () => {
  const app = appWith({ ENTRA_LOGIN_URL: 'https://entra.example/authorize', ENTRA_LOGIN_CLIENT_ID: 'my-app' })

  const response = await request(app).get('/login')
    .set('Host', 'demo.example').set('X-Forwarded-Proto', 'https').expect(302)

  const url = new URL(response.headers.location)
  assert.equal(url.origin + url.pathname, 'https://entra.example/authorize')
  assert.equal(url.searchParams.get('client_id'), 'my-app')
  assert.equal(url.searchParams.get('redirect_uri'), 'https://demo.example/signed-in')
  assert.equal(url.searchParams.get('response_type'), 'id_token')
})

test('each_login_should_have_its_own_nonce', async () => {
  const app = appWith({})

  assert.notEqual(await nonceFrom(app), await nonceFrom(app))
})

function appWith (env) {
  return buildApp(readConfig({ ENTRA_AUDIENCE: 'x', ...env }))
}

async function nonceFrom (app) {
  const response = await request(app).get('/login').expect(302)
  return new URL(response.headers.location).searchParams.get('nonce')
}
