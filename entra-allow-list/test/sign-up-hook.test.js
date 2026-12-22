// Entra's keys come from a stub HTTP server, so the real key fetch and signature check are exercised.
const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const { format } = require('node:util')
const request = require('supertest')
const { SignJWT, exportJWK, generateKeyPair } = require('jose')
const { buildApp } = require('../src/app')
const { readConfig } = require('../src/config')

const URL_PATH = '/entra/attribute-collection-start'
const ISSUER = 'https://entra.example/tenant/v2.0'
const AUDIENCE = '11111111-1111-1111-1111-111111111111'
const ENTRA_CALLER = '99045fe1-7639-4a75-9d4a-577b6ca3810f'
const SOMEONE_ELSE = '22222222-2222-2222-2222-222222222222'

let entra
let keys
let app

before(async () => {
  keys = await generateKeyPair('RS256')
  const jwks = { keys: [{ ...await exportJWK(keys.publicKey), kid: 'test-key', alg: 'RS256' }] }
  entra = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(jwks))
  })
  await new Promise(resolve => entra.listen(0, resolve))
  app = buildApp(readConfig({
    ENTRA_AUDIENCE: AUDIENCE,
    ENTRA_ISSUER: ISSUER,
    ENTRA_JWKS_URI: `http://localhost:${entra.address().port}/keys`
  }))
})

after(() => entra.close())

test('sign_up_from_a_listed_domain_should_continue', async () => {
  const response = await signUp('ada@hmcts.net', await token()).expect(200)

  assert.deepEqual(response.body, {
    data: {
      '@odata.type': 'microsoft.graph.onAttributeCollectionStartResponseData',
      actions: [{ '@odata.type': 'microsoft.graph.attributeCollectionStart.continueWithDefaultBehavior' }]
    }
  })
})

test('sign_up_from_any_other_domain_should_show_the_block_page', async () => {
  const response = await signUp('ada@example.com', await token()).expect(200)

  assert.deepEqual(response.body, {
    data: {
      '@odata.type': 'microsoft.graph.onAttributeCollectionStartResponseData',
      actions: [{
        '@odata.type': 'microsoft.graph.attributeCollectionStart.showBlockPage',
        title: 'Registration is not available',
        message: 'You need an email address from an approved organisation to register.'
      }]
    }
  })
})

test('email_should_be_found_under_either_name_entra_uses_for_it', async () => {
  const body = event('ada@hmcts.net')
  body.data.userSignUpInfo.identities[0].signInType = 'emailAddress'

  const response = await send(body, await token()).expect(200)

  assert.match(response.text, /continueWithDefaultBehavior/)
})

test('blocked_sign_up_should_log_the_domain_but_not_the_address', async t => {
  const log = t.mock.method(console, 'log', () => {})

  await signUp('ada@example.com', await token()).expect(200)

  const line = format(...log.mock.calls[0].arguments)
  assert.equal(line, 'Sign-up blocked: domain "example.com"')
})

test('sign_up_without_an_email_should_log_what_entra_sent_instead', async t => {
  const log = t.mock.method(console, 'log', () => {})
  const body = event('ada@example.com')
  body.data.userSignUpInfo = {
    attributes: { displayName: { value: 'Ada' } },
    identities: [{ signInType: 'federated', issuerAssignedId: 'ada@example.com' }]
  }

  await send(body, await token()).expect(200)

  const line = format(...log.mock.calls[0].arguments)
  assert.equal(line, 'Sign-up blocked: no email found, identity types ["federated"], attributes ["displayName"]')
})

test('sign_up_without_an_email_should_show_the_block_page', async () => {
  for (const body of [{}, { data: { userSignUpInfo: { identities: [] } } }]) {
    const response = await send(body, await token()).expect(200)
    assert.match(response.text, /showBlockPage/)
  }
})

test('signed_in_page_should_be_open_to_anyone', async () => {
  const response = await request(app).get('/signed-in').expect(200).expect('Content-Type', /html/)

  assert.match(response.text, /Nobody has signed in/)
})

test('signing_out_should_end_the_entra_session_and_come_back_to_the_page', async () => {
  const response = await request(app).get('/sign-out')
    .set('Host', 'demo.onrender.com').set('X-Forwarded-Proto', 'https').expect(302)

  const sentTo = new URL(response.headers.location)
  assert.equal(sentTo.origin + sentTo.pathname,
    'https://hmctsextsbox.ciamlogin.com/d44f885c-4fac-47bf-afde-d7d861ec4d7b/oauth2/v2.0/logout')
  assert.equal(sentTo.searchParams.get('post_logout_redirect_uri'), 'https://demo.onrender.com/signed-in')
})

test('call_without_a_token_should_be_refused', async () => {
  await request(app).post(URL_PATH).send(event('ada@hmcts.net')).expect(401)
})

test('token_issued_to_another_app_should_be_refused', async () => {
  await signUp('ada@hmcts.net', await token({ azp: SOMEONE_ELSE })).expect(401)
})

test('token_for_another_api_should_be_refused', async () => {
  await signUp('ada@hmcts.net', await token({ aud: SOMEONE_ELSE })).expect(401)
})

test('token_from_another_tenant_should_be_refused', async () => {
  await signUp('ada@hmcts.net', await token({ iss: 'https://entra.example/other/v2.0' })).expect(401)
})

test('expired_token_should_be_refused', async () => {
  await signUp('ada@hmcts.net', await token({ exp: Math.floor(Date.now() / 1000) - 60 })).expect(401)
})

test('token_signed_by_someone_else_should_be_refused', async () => {
  const forged = await generateKeyPair('RS256')
  await signUp('ada@hmcts.net', await token({}, forged.privateKey)).expect(401)
})

test('body_should_not_be_read_until_the_token_is_accepted', async () => {
  await request(app).post(URL_PATH).set('Content-Type', 'application/json').send('{not json').expect(401)
})

function signUp (email, bearer) {
  return send(event(email), bearer)
}

function send (body, bearer) {
  return request(app).post(URL_PATH).set('Authorization', `Bearer ${bearer}`).send(body)
}

function event (email) {
  return {
    type: 'microsoft.graph.authenticationEvent.attributeCollectionStart',
    data: {
      '@odata.type': 'microsoft.graph.onAttributeCollectionStartCalloutData',
      userSignUpInfo: {
        attributes: {},
        identities: [{ signInType: 'email', issuer: 'hmctsextsbox.onmicrosoft.com', issuerAssignedId: email }]
      }
    }
  }
}

function token (claims = {}, key = keys.privateKey) {
  const exp = Math.floor(Date.now() / 1000) + 300
  return new SignJWT({ iss: ISSUER, aud: AUDIENCE, azp: ENTRA_CALLER, exp, ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .sign(key)
}
