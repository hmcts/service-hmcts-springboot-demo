const { test } = require('node:test')
const assert = require('node:assert/strict')
const { isAllowed } = require('../src/allow-list')
const { readConfig } = require('../src/config')

const DOMAINS = ['hmcts.net', 'justice.gov.uk']

test('listed_domain_should_be_allowed_whatever_its_case', () => {
  for (const email of ['ada@hmcts.net', 'ADA@HMCTS.NET', 'ada@justice.gov.uk']) {
    assert.equal(isAllowed(email, DOMAINS), true, email)
  }
})

test('domain_that_only_resembles_a_listed_one_should_be_refused', () => {
  for (const email of ['ada@example.com', 'ada@evilhmcts.net', 'ada@hmcts.net.example.com',
    'ada@sub.hmcts.net', 'ada@hmcts.net@example.com']) {
    assert.equal(isAllowed(email, DOMAINS), false, email)
  }
})

test('something_that_is_not_an_email_address_should_be_refused', () => {
  for (const email of ['', 'hmcts.net', '@hmcts.net', 'ada@', undefined, 42]) {
    assert.equal(isAllowed(email, DOMAINS), false, String(email))
  }
})

test('starting_without_an_audience_should_say_which_setting_is_missing', () => {
  assert.throws(() => readConfig({}), /ENTRA_AUDIENCE/)
})

test('starting_with_an_empty_allow_list_should_be_refused', () => {
  assert.throws(() => readConfig({ ENTRA_AUDIENCE: 'x', ALLOW_LIST_DOMAINS: ' , ' }), /ALLOW_LIST_DOMAINS/)
})

test('listed_domains_should_be_trimmed_and_lower_cased', () => {
  assert.deepEqual(readConfig({ ENTRA_AUDIENCE: 'x', ALLOW_LIST_DOMAINS: ' HMCTS.net, a.uk' }).domains,
    ['hmcts.net', 'a.uk'])
})
