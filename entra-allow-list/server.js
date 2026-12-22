const { buildApp } = require('./src/app')
const { readConfig } = require('./src/config')

let config
try {
  config = readConfig(process.env)
} catch (err) {
  console.error(err.message)
  process.exit(1)
}

buildApp(config).listen(config.port, () => {
  console.log(`entra-allow-list listening on port ${config.port}`)
  console.log(`Allowed domains: ${config.domains.join(', ')}`)
})
