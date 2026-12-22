/** Matches the whole domain, so a subdomain has to be listed in its own right. */
function isAllowed (email, domains) {
  if (typeof email !== 'string') return false
  const at = email.lastIndexOf('@')
  return at > 0 && domains.includes(email.slice(at + 1).trim().toLowerCase())
}

module.exports = { isAllowed }
