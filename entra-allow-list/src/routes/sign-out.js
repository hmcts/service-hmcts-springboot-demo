/** Ends the Entra session. Entra only sends people back to an address registered on the app. */
function signOut (config) {
  return (req, res) => {
    const url = new URL(config.signOutUrl)
    url.searchParams.set('post_logout_redirect_uri', `${req.protocol}://${req.get('host')}/signed-in`)
    res.redirect(url.toString())
  }
}

module.exports = { signOut }
